/* A small, safe JSONPath engine (RFC 9535 subset): $ . .. [] * names, indexes (negative too), slices, unions, filters with
 * comparison / logical operators, existence tests and the functions length(), count(), value(), match(), search().
 * No eval, no new Function, bounded work: a query that needs more than MAX_STEPS node visits stops with an error. */
import { fail } from "./spec";
import { canonical, isObj, hasOwn, unsafeRegex } from "./an-kit";

const MAX_STEPS = 400_000;
const MAX_RESULTS = 10_000;

export interface PathNode {
  value: unknown;
  path: (string | number)[];
}

type Selector =
  | { t: "name"; name: string }
  | { t: "index"; i: number }
  | { t: "wild" }
  | { t: "slice"; a: number | null; b: number | null; step: number }
  | { t: "filter"; e: Expr };
interface Segment {
  desc: boolean;
  sels: Selector[];
}
type Expr =
  | { k: "lit"; v: unknown }
  | { k: "path"; abs: boolean; segs: Segment[] }
  | { k: "cmp"; op: string; l: Expr; r: Expr }
  | { k: "and" | "or"; l: Expr; r: Expr }
  | { k: "not"; e: Expr }
  | { k: "fn"; name: string; args: Expr[] };

const bad = (msg: string): never => fail("INVALID_JSONPATH", ["Invalid JSONPath: {m}.", "JSONPath មិនត្រឹមត្រូវ៖ {m}។"], { m: msg });

class P {
  i = 0;
  constructor(readonly s: string) {}
  peek(n = 0): string {
    return this.s[this.i + n] ?? "";
  }
  ws(): void {
    while (/\s/.test(this.peek())) this.i++;
  }
  eat(t: string): boolean {
    if (this.s.startsWith(t, this.i)) {
      this.i += t.length;
      return true;
    }
    return false;
  }
  need(t: string): void {
    if (!this.eat(t)) bad(`expected "${t}" at position ${this.i}`);
  }
  name(): string {
    const m = /^[A-Za-z_\u0080-\uFFFF][A-Za-z0-9_\u0080-\uFFFF-]*/.exec(this.s.slice(this.i, this.i + 256));
    if (!m) return bad(`expected a name at position ${this.i}`);
    this.i += m[0].length;
    return m[0];
  }
  str(): string {
    const q = this.peek();
    if (q !== "'" && q !== '"') return bad(`expected a string at position ${this.i}`);
    this.i++;
    let out = "";
    for (;;) {
      const c = this.peek();
      if (!c) return bad("unterminated string");
      this.i++;
      if (c === q) return out;
      if (c === "\\") {
        const n = this.peek();
        this.i++;
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", "/": "/", "\\": "\\", "'": "'", '"': '"' };
        if (n === "u") {
          const hex = this.s.slice(this.i, this.i + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) bad("bad \\u escape");
          out += String.fromCharCode(parseInt(hex, 16));
          this.i += 4;
        } else if (map[n] !== undefined) out += map[n];
        else bad(`unknown escape \\${n}`);
      } else out += c;
    }
  }
  int(): number | null {
    const m = /^-?\d+/.exec(this.s.slice(this.i, this.i + 20));
    if (!m) return null;
    this.i += m[0].length;
    const n = Number(m[0]);
    if (!Number.isSafeInteger(n)) bad("integer out of range");
    return n;
  }
  segments(allowRelative: boolean): Segment[] {
    const segs: Segment[] = [];
    for (;;) {
      if (this.eat("..")) {
        if (this.peek() === "[") segs.push({ desc: true, sels: this.bracket() });
        else if (this.eat("*")) segs.push({ desc: true, sels: [{ t: "wild" }] });
        else segs.push({ desc: true, sels: [{ t: "name", name: this.name() }] });
      } else if (this.peek() === ".") {
        this.i++;
        if (this.eat("*")) segs.push({ desc: false, sels: [{ t: "wild" }] });
        else segs.push({ desc: false, sels: [{ t: "name", name: this.name() }] });
      } else if (this.peek() === "[") segs.push({ desc: false, sels: this.bracket() });
      else break;
      if (segs.length > 64) bad("too many segments");
    }
    void allowRelative;
    return segs;
  }
  bracket(): Selector[] {
    this.need("[");
    const sels: Selector[] = [];
    for (;;) {
      this.ws();
      const c = this.peek();
      if (c === "*") {
        this.i++;
        sels.push({ t: "wild" });
      } else if (c === "'" || c === '"') sels.push({ t: "name", name: this.str() });
      else if (c === "?") {
        this.i++;
        this.ws();
        sels.push({ t: "filter", e: this.or() });
      } else {
        const a = this.int();
        this.ws();
        if (this.peek() === ":") {
          this.i++;
          this.ws();
          const b = this.int();
          this.ws();
          let step = 1;
          if (this.peek() === ":") {
            this.i++;
            this.ws();
            step = this.int() ?? 1;
          }
          sels.push({ t: "slice", a, b, step });
        } else if (a === null) bad(`unexpected "${c}" at position ${this.i}`);
        else sels.push({ t: "index", i: a });
      }
      this.ws();
      if (this.eat(",")) continue;
      this.need("]");
      return sels;
    }
  }
  or(): Expr {
    let l = this.and();
    for (;;) {
      this.ws();
      if (this.eat("||")) l = { k: "or", l, r: this.and() };
      else return l;
    }
  }
  and(): Expr {
    let l = this.unary();
    for (;;) {
      this.ws();
      if (this.eat("&&")) l = { k: "and", l, r: this.unary() };
      else return l;
    }
  }
  unary(): Expr {
    this.ws();
    if (this.peek() === "!" && this.peek(1) !== "=") {
      this.i++;
      return { k: "not", e: this.unary() };
    }
    const l = this.primary();
    this.ws();
    for (const op of ["==", "!=", "<=", ">=", "<", ">"]) {
      if (this.eat(op)) {
        this.ws();
        return { k: "cmp", op, l, r: this.primary() };
      }
    }
    return l;
  }
  primary(): Expr {
    this.ws();
    const c = this.peek();
    if (c === "(") {
      this.i++;
      const e = this.or();
      this.ws();
      this.need(")");
      return e;
    }
    if (c === "@" || c === "$") {
      this.i++;
      return { k: "path", abs: c === "$", segs: this.segments(true) };
    }
    if (c === "'" || c === '"') return { k: "lit", v: this.str() };
    const num = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(this.s.slice(this.i, this.i + 40));
    if (num) {
      this.i += num[0].length;
      return { k: "lit", v: Number(num[0]) };
    }
    const word = /^[a-z][a-z0-9_]*/.exec(this.s.slice(this.i, this.i + 40))?.[0];
    if (word) {
      this.i += word.length;
      if (word === "true") return { k: "lit", v: true };
      if (word === "false") return { k: "lit", v: false };
      if (word === "null") return { k: "lit", v: null };
      if (!["length", "count", "value", "match", "search"].includes(word)) bad(`unknown function ${word}`);
      this.need("(");
      const args: Expr[] = [];
      this.ws();
      if (!this.eat(")")) {
        for (;;) {
          args.push(this.or());
          this.ws();
          if (this.eat(",")) continue;
          this.need(")");
          break;
        }
      }
      return { k: "fn", name: word, args };
    }
    return bad(`unexpected "${c}" at position ${this.i}`);
  }
}

export interface CompiledPath {
  segs: Segment[];
}

export function compileJsonPath(src: string): CompiledPath {
  if (src.length > 2000) bad("the expression is longer than 2000 characters");
  const p = new P(src.trim());
  p.need("$");
  const segs = p.segments(false);
  if (p.i < p.s.length) bad(`unexpected "${p.peek()}" at position ${p.i}`);
  return { segs };
}

const NOTHING = Symbol("nothing");

export function normalizedPath(path: readonly (string | number)[]): string {
  return "$" + path.map((k) => (typeof k === "number" ? `[${k}]` : `['${k.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}']`)).join("");
}

export function queryJsonPath(root: unknown, src: string): PathNode[] {
  const { segs } = compileJsonPath(src);
  let steps = 0;
  const tick = (): void => {
    if (++steps > MAX_STEPS)
      fail(
        "QUERY_TOO_COMPLEX",
        ["The query needs too many steps (limit {n}). Make it more specific.", "សំណួរត្រូវការជំហានច្រើនពេក (ដែនកំណត់ {n})។ សូមធ្វើឲ្យជាក់លាក់ជាងនេះ។"],
        { n: MAX_STEPS },
      );
  };

  const children = (n: PathNode): PathNode[] => {
    const v = n.value;
    if (Array.isArray(v)) return v.map((x, i) => ({ value: x, path: [...n.path, i] }));
    if (isObj(v)) return Object.keys(v).map((k) => ({ value: v[k], path: [...n.path, k] }));
    return [];
  };
  const descendants = (n: PathNode, out: PathNode[]): void => {
    const stack = [n];
    while (stack.length) {
      const cur = stack.pop()!;
      tick();
      out.push(cur);
      const ch = children(cur);
      for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
    }
  };

  const applySel = (n: PathNode, s: Selector, ctx: { root: unknown }): PathNode[] => {
    tick();
    const v = n.value;
    switch (s.t) {
      case "name":
        return isObj(v) && hasOwn(v, s.name) ? [{ value: v[s.name], path: [...n.path, s.name] }] : [];
      case "index": {
        if (!Array.isArray(v)) return [];
        const i = s.i < 0 ? v.length + s.i : s.i;
        return i >= 0 && i < v.length ? [{ value: v[i], path: [...n.path, i] }] : [];
      }
      case "wild":
        return children(n);
      case "slice": {
        if (!Array.isArray(v) || s.step === 0) return [];
        const len = v.length;
        const norm = (x: number): number => (x >= 0 ? x : len + x);
        const out: PathNode[] = [];
        if (s.step > 0) {
          const lo = Math.min(Math.max(s.a === null ? 0 : norm(s.a), 0), len);
          const hi = Math.min(Math.max(s.b === null ? len : norm(s.b), 0), len);
          for (let i = lo; i < hi; i += s.step) out.push({ value: v[i], path: [...n.path, i] });
        } else {
          const lo = Math.min(Math.max(s.b === null ? -1 : norm(s.b), -1), len - 1);
          const hi = Math.min(Math.max(s.a === null ? len - 1 : norm(s.a), -1), len - 1);
          for (let i = hi; i > lo; i += s.step) out.push({ value: v[i], path: [...n.path, i] });
        }
        return out;
      }
      case "filter":
        return children(n).filter((c) => truthy(evalExpr(s.e, c, ctx)));
    }
  };

  const run = (start: PathNode[], sg: Segment[], ctx: { root: unknown }): PathNode[] => {
    let cur = start;
    for (const seg of sg) {
      const next: PathNode[] = [];
      for (const n of cur) {
        const scope: PathNode[] = [];
        if (seg.desc) descendants(n, scope);
        else scope.push(n);
        for (const sn of scope) for (const sel of seg.sels) for (const r of applySel(sn, sel, ctx)) next.push(r);
        if (next.length > MAX_RESULTS * 4) fail("QUERY_TOO_COMPLEX", ["The query matched too many nodes.", "សំណួរត្រូវនឹង node ច្រើនពេក។"]);
      }
      cur = next;
    }
    return cur;
  };

  type Val = unknown | typeof NOTHING | { nodes: PathNode[] };
  const isNodes = (x: Val): x is { nodes: PathNode[] } =>
    typeof x === "object" && x !== null && "nodes" in x && Array.isArray((x as { nodes: unknown }).nodes) && Object.keys(x).length === 1;
  function truthy(x: Val): boolean {
    if (isNodes(x)) return x.nodes.length > 0;
    return x === true;
  }
  const single = (x: Val): unknown => {
    if (isNodes(x)) return x.nodes.length === 1 ? x.nodes[0].value : NOTHING;
    return x;
  };
  const eq = (a: unknown, b: unknown): boolean => (a === NOTHING || b === NOTHING ? a === b : canonical(a) === canonical(b));
  function evalExpr(e: Expr, cur: PathNode, ctx: { root: unknown }): Val {
    tick();
    switch (e.k) {
      case "lit":
        return e.v;
      case "path":
        return { nodes: run([e.abs ? { value: ctx.root, path: [] } : cur], e.segs, ctx) };
      case "not":
        return !truthy(evalExpr(e.e, cur, ctx));
      case "and":
        return truthy(evalExpr(e.l, cur, ctx)) && truthy(evalExpr(e.r, cur, ctx));
      case "or":
        return truthy(evalExpr(e.l, cur, ctx)) || truthy(evalExpr(e.r, cur, ctx));
      case "cmp": {
        const l = single(evalExpr(e.l, cur, ctx));
        const r = single(evalExpr(e.r, cur, ctx));
        if (e.op === "==") return eq(l, r);
        if (e.op === "!=") return !eq(l, r);
        const comparable = (typeof l === "number" && typeof r === "number") || (typeof l === "string" && typeof r === "string");
        if (e.op === "<=" && eq(l, r)) return true;
        if (e.op === ">=" && eq(l, r)) return true;
        if (!comparable) return false;
        const a = l as number | string;
        const b = r as number | string;
        return e.op.startsWith("<") ? a < b : a > b;
      }
      case "fn": {
        const args = e.args.map((a) => evalExpr(a, cur, ctx));
        if (e.name === "count") return isNodes(args[0]) ? args[0].nodes.length : NOTHING;
        if (e.name === "value") return single(args[0]);
        if (e.name === "length") {
          const v = single(args[0]);
          if (typeof v === "string") return [...v].length;
          if (Array.isArray(v)) return v.length;
          if (isObj(v)) return Object.keys(v).length;
          return NOTHING;
        }
        const s = single(args[0]);
        const pat = single(args[1]);
        if (typeof s !== "string" || typeof pat !== "string" || s.length > 20_000 || unsafeRegex(pat)) return false;
        try {
          return new RegExp(e.name === "match" ? `^(?:${pat})$` : pat, "u").test(s);
        } catch {
          return false;
        }
      }
    }
  }
  const ctx = { root };
  const res = run([{ value: root, path: [] }], segs, ctx);
  if (res.length > MAX_RESULTS)
    fail("QUERY_TOO_COMPLEX", ["The query matched more than {n} nodes.", "សំណួរត្រូវនឹងច្រើនជាង {n} node។"], { n: MAX_RESULTS });
  return res;
}
