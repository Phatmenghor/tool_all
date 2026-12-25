/* A small safe arithmetic evaluator for formula columns: numbers, column names, + - * / % ^, parentheses, round/min/max/abs/floor/ceil/sqrt, no eval. */
import { fail } from "./spec";

type Tok = { t: "n"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };
function lex(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|([-+*/%^(),]))/y;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) {
      if (!src.slice(pos).trim()) break;
      fail("badField", { field: src });
    }
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: "n", v: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ t: "id", v: m[2] });
    else out.push({ t: "op", v: m[3] });
  }
  return out;
}
const FN: Record<string, (...a: number[]) => number> = {
  round: (a, d = 0) => Math.round(a * 10 ** d) / 10 ** d,
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  sqrt: Math.sqrt,
};

export function evalFormula(src: string, vars: Record<string, unknown>): number {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v?: string) => {
    const t = toks[p];
    if (!t || (v && !(t.t === "op" && t.v === v))) fail("badField", { field: src });
    p++;
    return t;
  };
  const expr = (): number => {
    let v = term();
    for (let t = peek(); t?.t === "op" && (t.v === "+" || t.v === "-"); t = peek()) {
      p++;
      const r = term();
      v = t.v === "+" ? v + r : v - r;
    }
    return v;
  };
  const term = (): number => {
    let v = pow();
    for (let t = peek(); t?.t === "op" && (t.v === "*" || t.v === "/" || t.v === "%"); t = peek()) {
      p++;
      const r = pow();
      v = t.v === "*" ? v * r : t.v === "/" ? v / r : v % r;
    }
    return v;
  };
  const pow = (): number => {
    const b = unary();
    const t = peek();
    if (t?.t === "op" && t.v === "^") {
      p++;
      return b ** pow();
    }
    return b;
  };
  const unary = (): number => {
    const t = peek();
    if (t?.t === "op" && t.v === "-") {
      p++;
      return -unary();
    }
    if (t?.t === "op" && t.v === "+") {
      p++;
      return unary();
    }
    return atom();
  };
  const atom = (): number => {
    const t = eat();
    if (t.t === "n") return t.v;
    if (t.t === "op" && t.v === "(") {
      const v = expr();
      eat(")");
      return v;
    }
    if (t.t === "id") {
      const nx = peek();
      if (nx?.t === "op" && nx.v === "(") {
        p++;
        const args: number[] = [];
        if (!(peek()?.t === "op" && (peek() as { v: string }).v === ")")) {
          args.push(expr());
          while (peek()?.t === "op" && (peek() as { v: string }).v === ",") {
            p++;
            args.push(expr());
          }
        }
        eat(")");
        const f = FN[t.v];
        if (!f) fail("unknownField", { field: t.v });
        return f(...args);
      }
      if (!Object.hasOwn(vars, t.v)) fail("unknownColumn", { column: t.v });
      return Number(vars[t.v]);
    }
    return fail("badField", { field: src });
  };
  const v = expr();
  if (p < toks.length) fail("badField", { field: src });
  return v;
}
