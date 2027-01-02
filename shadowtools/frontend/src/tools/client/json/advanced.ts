/* JSON Tools: queries, patches, comparing, viewers, data generation and array utilities (groups C and E). No eval and no new Function anywhere. */
import jmespath from "jmespath";
import { Opts } from "../shared/opts";
import { FileOut, TextOut } from "../shared/report";
import {
  E,
  J,
  JObj,
  bytes,
  deepEqual,
  dump,
  indentOf,
  isObj,
  out,
  plain,
  readJson,
  readText,
  sizeText,
  splitPath,
  typeOf,
  tableCell,
  walk,
  file,
} from "./core";
import { deepMerge, maskValue } from "./edit";
import { jsonTablePage } from "./table";

type Fn = (o: Opts) => TextOut | FileOut;
const esc = (s: string) => JSON.stringify(s);
const getAt = (v: J, steps: string[]): J | undefined => {
  let cur: J | undefined = v;
  for (const s of steps) {
    if (Array.isArray(cur)) {
      const i = s === "-" ? NaN : Number(s);
      cur = Number.isInteger(i) ? cur[i < 0 ? cur.length + i : i] : undefined;
    } else if (isObj(cur) && Object.prototype.hasOwnProperty.call(cur, s)) cur = cur[s];
    else return undefined;
  }
  return cur;
};
const BAD = new Set(["__proto__", "constructor", "prototype"]);
const guardKey = (k: string) => {
  if (BAD.has(k)) throw E("UNSAFE_KEY", `The key "${k}" is not allowed because it could change how objects behave.`);
};

// ---------------------------------------------------------------------------------------------- safe expression language
type Tok = { t: "num" | "str" | "id" | "op" | "end"; v: string };
function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  const re =
    /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(@|\$|[A-Za-z_][\w]*)|(&&|\|\||==|!=|<=|>=|=~|[-+*/%<>!(),.[\]?:]))/gy;
  let i = 0;
  while (i < src.length) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) {
      if (/^\s*$/.test(src.slice(i))) break;
      throw E("INVALID_EXPRESSION", `The expression has an unexpected character near "${src.slice(i).trim().slice(0, 12)}".`);
    }
    i = re.lastIndex;
    if (m[1] !== undefined) toks.push({ t: "num", v: m[1] });
    else if (m[2] !== undefined) toks.push({ t: "str", v: JSON.parse(`"${m[2]}"`) as string });
    else if (m[3] !== undefined) toks.push({ t: "str", v: m[3].replace(/\\(.)/g, "$1") });
    else if (m[4] !== undefined) toks.push({ t: "id", v: m[4] });
    else toks.push({ t: "op", v: m[5] });
  }
  toks.push({ t: "end", v: "" });
  return toks;
}
const FUNCS: Record<string, (a: J[]) => J> = {
  len: (a) => (typeof a[0] === "string" || Array.isArray(a[0]) ? a[0].length : isObj(a[0]) ? Object.keys(a[0]).length : 0),
  sum: (a) => (Array.isArray(a[0]) ? a[0].reduce<number>((s, x) => s + (typeof x === "number" ? x : 0), 0) : 0),
  avg: (a) => {
    const l = Array.isArray(a[0]) ? a[0].filter((x): x is number => typeof x === "number") : [];
    return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;
  },
  min: (a) => {
    const l = (Array.isArray(a[0]) ? a[0] : a).filter((x): x is number => typeof x === "number");
    return l.length ? Math.min(...l) : null;
  },
  max: (a) => {
    const l = (Array.isArray(a[0]) ? a[0] : a).filter((x): x is number => typeof x === "number");
    return l.length ? Math.max(...l) : null;
  },
  upper: (a) => String(a[0] ?? "").toUpperCase(),
  lower: (a) => String(a[0] ?? "").toLowerCase(),
  trim: (a) => String(a[0] ?? "").trim(),
  contains: (a) =>
    typeof a[0] === "string" ? a[0].includes(String(a[1])) : Array.isArray(a[0]) ? a[0].some((x) => deepEqual(x, a[1])) : false,
  startsWith: (a) => String(a[0]).startsWith(String(a[1])),
  endsWith: (a) => String(a[0]).endsWith(String(a[1])),
  round: (a) => Math.round(Number(a[0]) * 10 ** Number(a[1] ?? 0)) / 10 ** Number(a[1] ?? 0),
  abs: (a) => Math.abs(Number(a[0])),
  floor: (a) => Math.floor(Number(a[0])),
  ceil: (a) => Math.ceil(Number(a[0])),
  type: (a) => typeOf(a[0]),
  keys: (a) => (isObj(a[0]) ? Object.keys(a[0]) : []),
  exists: (a) => a[0] !== undefined && a[0] !== null,
};
/** Evaluates a small expression language (paths, numbers, strings, comparison, arithmetic, && || !, ?:, a few functions) against a value. */
function evalExpr(src: string, data: J, scope?: J): J {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p],
    next = () => toks[p++];
  const isOp = (v: string) => peek().t === "op" && peek().v === v;
  let steps = 0;
  const tick = () => {
    if (++steps > 100000) throw E("EXPRESSION_TOO_LONG", "The expression is too complex.");
  };
  const truthy = (v: J) => !(v === null || v === false || v === 0 || v === "" || (Array.isArray(v) && v.length === 0));
  const prim = (): J => {
    const t = next();
    if (t.t === "num") return Number(t.v);
    if (t.t === "str") return t.v;
    if (t.t === "op" && t.v === "(") {
      const v = ternary();
      if (!isOp(")")) throw E("INVALID_EXPRESSION", "A closing ) is missing.");
      next();
      return v;
    }
    if (t.t === "op" && t.v === "-") return -Number(prim());
    if (t.t === "op" && t.v === "!") return !truthy(prim());
    if (t.t === "id") {
      if (t.v === "true") return true;
      if (t.v === "false") return false;
      if (t.v === "null") return null;
      if (isOp("(")) {
        next();
        const args: J[] = [];
        if (!isOp(")"))
          for (;;) {
            args.push(ternary());
            if (isOp(",")) {
              next();
              continue;
            }
            break;
          }
        if (!isOp(")")) throw E("INVALID_EXPRESSION", "A closing ) is missing.");
        next();
        const f = Object.prototype.hasOwnProperty.call(FUNCS, t.v) ? FUNCS[t.v] : undefined;
        if (!f) throw E("UNKNOWN_FUNCTION", `The function ${t.v}() does not exist. Available: ${Object.keys(FUNCS).join(", ")}.`);
        return f(args);
      }
      let cur: J | undefined = t.v === "@" ? (scope ?? data) : t.v === "$" ? data : getAt(scope ?? data, [t.v]);
      for (;;) {
        if (isOp(".") && toks[p + 1]?.t === "id") {
          next();
          const k = next().v;
          cur =
            k === "length" && (Array.isArray(cur) || typeof cur === "string")
              ? cur.length
              : Array.isArray(cur)
                ? cur.map((x) => getAt(x ?? null, [k])).filter((x) => x !== undefined && x !== null)
                : getAt(cur ?? null, [k]);
        } else if (isOp("[")) {
          next();
          const idx = ternary();
          if (!isOp("]")) throw E("INVALID_EXPRESSION", "A closing ] is missing.");
          next();
          cur = getAt(cur ?? null, [String(idx)]);
        } else break;
      }
      return cur === undefined ? null : cur;
    }
    throw E("INVALID_EXPRESSION", "The expression is not complete.");
  };
  const bin = (next_: () => J, ops: string[], f: (op: string, a: J, b: J) => J) => (): J => {
    let l = next_();
    while (peek().t === "op" && ops.includes(peek().v)) {
      tick();
      const op = next().v;
      l = f(op, l, next_());
    }
    return l;
  };
  const mul = bin(prim, ["*", "/", "%"], (op, a, b) =>
    op === "*" ? Number(a) * Number(b) : op === "/" ? Number(a) / Number(b) : Number(a) % Number(b),
  );
  const add = bin(mul, ["+", "-"], (op, a, b) =>
    op === "+"
      ? typeof a === "string" || typeof b === "string"
        ? String(a ?? "") + String(b ?? "")
        : Number(a) + Number(b)
      : Number(a) - Number(b),
  );
  const cmp = bin(add, ["<", ">", "<=", ">=", "=~"], (op, a, b) => {
    if (op === "=~") {
      try {
        return new RegExp(String(b)).test(String(a));
      } catch {
        throw E("INVALID_REGEX", "The pattern after =~ is not a valid regular expression.");
      }
    }
    const x = a as number,
      y = b as number;
    return op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y;
  });
  const eq = bin(cmp, ["==", "!="], (op, a, b) => (op === "==" ? deepEqual(a, b) : !deepEqual(a, b)));
  const and = bin(eq, ["&&"], (_op, a, b) => (truthy(a) ? b : a));
  const or = bin(and, ["||"], (_op, a, b) => (truthy(a) ? a : b));
  const ternary = (): J => {
    const c = or();
    if (isOp("?")) {
      next();
      const a = ternary();
      if (!isOp(":")) throw E("INVALID_EXPRESSION", "A ':' is missing in the ? : expression.");
      next();
      const b = ternary();
      return truthy(c) ? a : b;
    }
    return c;
  };
  const v = ternary();
  if (peek().t !== "end") throw E("INVALID_EXPRESSION", `The expression has something unexpected near "${peek().v}".`);
  return v;
}

// ---------------------------------------------------------------------------------------------- JSONPath (own safe implementation)
function jsonPath(root: J, expr: string): { value: J; path: string }[] {
  const src = expr.trim();
  if (!src.startsWith("$")) throw E("INVALID_JSONPATH", "A JSONPath expression starts with $, for example $.store.book[*].title");
  let i = 1;
  let nodes: { value: J; path: string }[] = [{ value: root, path: "$" }];
  const bad = (m: string): never => {
    throw E("INVALID_JSONPATH", `Enter a valid JSONPath expression: ${m}`);
  };
  const children = (n: { value: J; path: string }) =>
    Array.isArray(n.value)
      ? n.value.map((v, k) => ({ value: v, path: `${n.path}[${k}]` }))
      : isObj(n.value)
        ? Object.keys(n.value).map((k) => ({ value: (n.value as JObj)[k], path: `${n.path}[${esc(k)}]` }))
        : [];
  const descendants = (n: { value: J; path: string }): { value: J; path: string }[] => {
    const res = [n];
    const stack = [n];
    let guard = 0;
    while (stack.length) {
      const c = stack.pop()!;
      for (const ch of children(c)) {
        if (++guard > 200000) throw E("TOO_MANY_NODES", "The data has too many values to search with .. here.");
        res.push(ch);
        stack.push(ch);
      }
    }
    return res;
  };
  const pick = (name: string) =>
    nodes.flatMap((n) =>
      isObj(n.value) && Object.prototype.hasOwnProperty.call(n.value, name)
        ? [{ value: n.value[name], path: `${n.path}[${esc(name)}]` }]
        : [],
    );
  while (i < src.length) {
    if (src.startsWith("..", i)) {
      i += 2;
      nodes = nodes.flatMap(descendants);
      if (src[i] === "[") continue;
      if (src[i] === "*") {
        i++;
        nodes = nodes.flatMap(children);
        continue;
      }
      const m = /^[\p{L}\p{N}_$-]+/u.exec(src.slice(i));
      if (!m) bad("a name is missing after ..");
      i += m![0].length;
      nodes = (() => {
        const nm = m![0];
        return nodes.flatMap((n) =>
          isObj(n.value) && Object.prototype.hasOwnProperty.call(n.value, nm)
            ? [{ value: n.value[nm], path: `${n.path}[${esc(nm)}]` }]
            : [],
        );
      })();
    } else if (src[i] === ".") {
      i++;
      if (src[i] === "*") {
        i++;
        nodes = nodes.flatMap(children);
        continue;
      }
      const m = /^[\p{L}\p{N}_$-]+/u.exec(src.slice(i));
      if (!m) bad("a name is missing after .");
      i += m![0].length;
      nodes = pick(m![0]);
    } else if (src[i] === "[") {
      let depth = 0,
        j = i,
        inS: string | null = null;
      for (; j < src.length; j++) {
        const ch = src[j];
        if (inS) {
          if (ch === "\\") j++;
          else if (ch === inS) inS = null;
        } else if (ch === "'" || ch === '"') inS = ch;
        else if (ch === "[") depth++;
        else if (ch === "]") {
          depth--;
          if (depth === 0) break;
        }
      }
      if (j >= src.length) bad("a closing ] is missing");
      const inner = src.slice(i + 1, j).trim();
      i = j + 1;
      if (inner === "*") nodes = nodes.flatMap(children);
      else if (inner.startsWith("?")) {
        const cond = inner.replace(/^\?\s*\(?/, "").replace(/\)?\s*$/, "");
        nodes = nodes.flatMap(children).filter((n) => {
          try {
            const r = evalExpr(cond.replace(/@/g, "@"), root, n.value);
            return !(r === null || r === false || r === 0 || r === "");
          } catch (e) {
            if (e instanceof Error && "code" in e) throw e;
            return false;
          }
        });
      } else if (/^-?\d*:-?\d*(:-?\d+)?$/.test(inner)) {
        const [a, b, c] = inner.split(":");
        nodes = nodes.flatMap((n) => {
          if (!Array.isArray(n.value)) return [];
          const len = n.value.length,
            step = c ? Number(c) : 1;
          if (!step) bad("the step cannot be 0");
          let s = a === "" ? (step > 0 ? 0 : len - 1) : Number(a),
            e = b === "" ? (step > 0 ? len : -len - 1) : Number(b);
          if (s < 0) s += len;
          if (e < 0) e += len;
          const r: { value: J; path: string }[] = [];
          if (step > 0)
            for (let k = Math.max(0, s); k < Math.min(len, e); k += step) r.push({ value: n.value[k], path: `${n.path}[${k}]` });
          else for (let k = Math.min(len - 1, s); k > Math.max(-1, e); k += step) r.push({ value: n.value[k], path: `${n.path}[${k}]` });
          return r;
        });
      } else {
        const parts = inner.split(/,(?=(?:[^'"]*['"][^'"]*['"])*[^'"]*$)/).map((s) => s.trim());
        nodes = nodes.flatMap((n) =>
          parts.flatMap((part) => {
            if (/^-?\d+$/.test(part)) {
              if (!Array.isArray(n.value)) return [];
              let k = Number(part);
              if (k < 0) k += n.value.length;
              return k >= 0 && k < n.value.length ? [{ value: n.value[k], path: `${n.path}[${k}]` }] : [];
            }
            const m = /^(['"])(.*)\1$/.exec(part);
            if (!m) return bad(`"${part}" is not a number or a quoted name`);
            const nm = m[2].replace(/\\(.)/g, "$1");
            return isObj(n.value) && Object.prototype.hasOwnProperty.call(n.value, nm)
              ? [{ value: n.value[nm], path: `${n.path}[${esc(nm)}]` }]
              : [];
          }),
        );
      }
    } else bad(`unexpected "${src[i]}"`);
    if (nodes.length > 100000) throw E("TOO_MANY_NODES", "This query matches too many values.");
  }
  return nodes;
}
const queryResult = (res: J[], o: Opts, extra: string[] = []) =>
  out(
    dump(res.length === 1 && o.bool("unwrap", false) ? res[0] : res, indentOf(o)) + "\n",
    "result.json",
    { matches: res.length },
    undefined,
    extra,
  );
const jsonpathTool: Fn = (o) => {
  const { value } = readJson(o);
  const expr = o.str("query", "", true) ?? "";
  const limit = o.int("limit", 0, 0, 1000000);
  const nodes = jsonPath(value, expr).slice(0, limit || undefined);
  return o.bool("paths", false)
    ? out(nodes.map((n) => n.path).join("\n") + "\n", "paths.txt", { matches: nodes.length })
    : queryResult(
        nodes.map((n) => n.value),
        o,
      );
};
const jmespathTool: Fn = (o) => {
  const { value } = readJson(o);
  const expr = (o.str("query", "", true) ?? "").trim();
  let r: unknown;
  try {
    // The query box is shared with JSONPath, so its leading "$" is accepted here too.
    r = jmespath.search(value as never, expr === "$" ? "@" : expr.replace(/^\$(?:\.(?!\.)|(?=\[))/, ""));
  } catch (e) {
    throw E("INVALID_JMESPATH", `Enter a valid JMESPath expression: ${e instanceof Error ? e.message.slice(0, 160) : "not valid"}`);
  }
  const limit = o.int("limit", 0, 0, 1000000);
  if (limit && Array.isArray(r)) r = r.slice(0, limit);
  const j = plain((r === undefined ? null : r) as J);
  return out(dump(j, indentOf(o)) + "\n", "result.json", { matches: Array.isArray(j) ? j.length : j === null ? 0 : 1 });
};
const queryEditor: Fn = (o) => ((o.str("language", "jsonpath") ?? "jsonpath") === "jmespath" ? jmespathTool(o) : jsonpathTool(o));
const pointerTool: Fn = (o) => {
  const { value } = readJson(o);
  const ptr = o.str("pointer", "", false) ?? "";
  if (ptr !== "" && !ptr.startsWith("/"))
    throw E("INVALID_POINTER", "A JSON Pointer is empty or starts with /, for example /store/book/0/title.");
  const steps =
    ptr === ""
      ? []
      : ptr
          .slice(1)
          .split("/")
          .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
  let v = getAt(value, steps);
  if (v === undefined && o.bool("missingAsNull", false)) v = null;
  if (v === undefined) throw E("NOT_FOUND", `Nothing exists at ${ptr || "(the root)"}.`);
  const list: string[] = [];
  if (o.bool("listAll", false)) walk(value, (_x, p) => list.push(p));
  return out(dump(v, indentOf(o)) + "\n" + (list.length ? `\nAll paths:\n${list.slice(0, 1000).join("\n")}\n` : ""), "result.json", {
    type: typeOf(v),
  });
};
const expression: Fn = (o) => {
  const { value } = readJson(o);
  const expr = (o.str("expression", "", true) ?? "").trim();
  const r = Array.isArray(value) && o.bool("perItem", false) ? value.map((it) => evalExpr(expr, it, it)) : evalExpr(expr, value);
  return out(dump(r, indentOf(o)) + "\n", "result.json", { type: typeOf(r) });
};

// ---------------------------------------------------------------------------------------------- patches
type Op = { op: string; path: string; value?: J; from?: string };
const enc = (s: string) => s.replace(/~/g, "~0").replace(/\//g, "~1");
function diffOps(a: J, b: J, path = ""): Op[] {
  if (deepEqual(a, b)) return [];
  if (Array.isArray(a) && Array.isArray(b)) {
    const ops: Op[] = [];
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) ops.push(...diffOps(a[i], b[i], `${path}/${i}`));
    for (let i = a.length - 1; i >= b.length; i--) ops.push({ op: "remove", path: `${path}/${i}` });
    for (let i = a.length; i < b.length; i++) ops.push({ op: "add", path: `${path}/-`, value: b[i] });
    return ops;
  }
  if (isObj(a) && isObj(b)) {
    const ops: Op[] = [];
    for (const k of Object.keys(a)) {
      if (!(k in b)) ops.push({ op: "remove", path: `${path}/${enc(k)}` });
      else ops.push(...diffOps(a[k], b[k], `${path}/${enc(k)}`));
    }
    for (const k of Object.keys(b)) if (!(k in a)) ops.push({ op: "add", path: `${path}/${enc(k)}`, value: b[k] });
    return ops;
  }
  return [{ op: "replace", path, value: b }];
}
function applyPatch(doc: J, ops: Op[]): J {
  let root: J = JSON.parse(JSON.stringify(doc)) as J;
  const parts = (p: string) => {
    if (p !== "" && !p.startsWith("/")) throw E("INVALID_PATCH", `The path "${p}" must start with /.`);
    return p === ""
      ? []
      : p
          .slice(1)
          .split("/")
          .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
  };
  const parent = (steps: string[], p: string): { holder: J; last: string } => {
    const holder = getAt(root, steps.slice(0, -1));
    if (holder === undefined || holder === null || typeof holder !== "object")
      throw E("PATCH_CONFLICT", `Cannot apply the patch: the path ${p} does not exist.`);
    return { holder, last: steps[steps.length - 1] };
  };
  const read = (p: string): J => {
    const v = getAt(root, parts(p));
    if (v === undefined) throw E("PATCH_CONFLICT", `Cannot apply the patch: ${p} does not exist.`);
    return v;
  };
  const put = (p: string, v: J, insert: boolean) => {
    const st = parts(p);
    if (!st.length) {
      root = v;
      return;
    }
    st.forEach(guardKey);
    const { holder, last } = parent(st, p);
    if (Array.isArray(holder)) {
      const i = last === "-" ? holder.length : Number(last);
      if (!Number.isInteger(i) || i < 0 || i > holder.length)
        throw E("PATCH_CONFLICT", `Cannot apply the patch: the position ${last} in ${p} is outside the list.`);
      if (insert) holder.splice(i, 0, v);
      else holder[i] = v;
    } else (holder as JObj)[last] = v;
  };
  const del = (p: string): J => {
    const st = parts(p);
    if (!st.length) throw E("PATCH_CONFLICT", "The whole document cannot be removed.");
    const { holder, last } = parent(st, p);
    if (Array.isArray(holder)) {
      const i = Number(last);
      if (!(i >= 0 && i < holder.length)) throw E("PATCH_CONFLICT", `Cannot apply the patch: ${p} does not exist.`);
      return holder.splice(i, 1)[0];
    }
    if (!(last in (holder as JObj))) throw E("PATCH_CONFLICT", `Cannot apply the patch: ${p} does not exist.`);
    const old = (holder as JObj)[last];
    delete (holder as JObj)[last];
    return old;
  };
  ops.forEach((op, n) => {
    const at = `operation ${n + 1}`;
    if (!isObj(op) || typeof op.op !== "string" || typeof op.path !== "string")
      throw E("INVALID_PATCH", `The ${at} needs "op" and "path".`);
    switch (op.op) {
      case "add":
        put(op.path, op.value as J, true);
        break;
      case "replace":
        read(op.path);
        put(op.path, op.value as J, false);
        break;
      case "remove":
        del(op.path);
        break;
      case "move": {
        if (typeof op.from !== "string") throw E("INVALID_PATCH", `The ${at} needs "from".`);
        const v = del(op.from);
        put(op.path, v, true);
        break;
      }
      case "copy": {
        if (typeof op.from !== "string") throw E("INVALID_PATCH", `The ${at} needs "from".`);
        put(op.path, JSON.parse(JSON.stringify(read(op.from))) as J, true);
        break;
      }
      case "test":
        if (!deepEqual(read(op.path), op.value as J))
          throw E("PATCH_TEST_FAILED", `The test in ${at} failed: ${op.path} does not have the expected value.`);
        break;
      default:
        throw E("INVALID_PATCH", `The ${at} uses "${String(op.op)}", which is not a JSON Patch operation.`);
    }
  });
  return root;
}
const patchGenerate: Fn = (o) => {
  const a = readJson(o, "input", "the original JSON").value,
    b = readJson(o, "input2", "the changed JSON").value;
  const ops = diffOps(a, b);
  if (o.bool("testOriginal", false)) ops.unshift({ op: "test", path: "", value: a });
  return out(dump(ops as unknown as J, indentOf(o)) + "\n", "patch.json", { operations: ops.length });
};
const patchApply: Fn = (o) => {
  const doc = readJson(o, "input", "the JSON").value;
  const patch = readJson(o, "patch", "the patch").value;
  if (!Array.isArray(patch))
    throw E("INVALID_PATCH", 'A JSON Patch is a list of operations, such as [{"op":"add","path":"/a","value":1}].');
  const res = applyPatch(doc, patch as unknown as Op[]);
  return out(dump(res, indentOf(o), o.bool("sortKeys", false)) + "\n", "patched.json", { operations: patch.length });
};
function mergePatchApply(target: J, patch: J): J {
  if (!isObj(patch)) return patch;
  const base: JObj = isObj(target) ? { ...target } : {};
  for (const k of Object.keys(patch)) {
    guardKey(k);
    if (patch[k] === null) delete base[k];
    else
      Object.defineProperty(base, k, {
        value: mergePatchApply(base[k] ?? null, patch[k]),
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
  return base;
}
const mergePatchTool: Fn = (o) => {
  const doc = readJson(o, "input", "the JSON").value;
  if ((o.str("mode", "apply") ?? "apply") === "create") {
    const b = readJson(o, "patch", "the changed JSON").value;
    const mk = (a: J, c: J): J => {
      if (!isObj(a) || !isObj(c)) return c;
      const r: JObj = {};
      for (const k of Object.keys(a)) if (!(k in c)) r[k] = null;
      for (const k of Object.keys(c))
        if (!(k in a)) r[k] = c[k];
        else if (!deepEqual(a[k], c[k])) r[k] = mk(a[k], c[k]);
      return r;
    };
    return out(dump(mk(doc, b), indentOf(o), o.bool("sortKeys", false)) + "\n", "merge-patch.json", {}, undefined, [
      "A merge patch cannot set a value to null, because null means delete.",
    ]);
  }
  const patch = readJson(o, "patch", "the merge patch").value;
  return out(dump(mergePatchApply(doc, patch), indentOf(o), o.bool("sortKeys", false)) + "\n", "merged.json", {});
};

// ---------------------------------------------------------------------------------------------- compare
interface Change {
  kind: "added" | "removed" | "changed";
  path: string;
  a?: J;
  b?: J;
}
function compare(a: J, b: J, arrays: "index" | "unordered" | string, path = "$", res: Change[] = [], depth = 0): Change[] {
  if (depth > 200) throw E("TOO_DEEP", "The data is nested too deeply to compare.");
  if (Array.isArray(a) && Array.isArray(b)) {
    if (arrays === "unordered") {
      const bs = b.map((x) => dump(x, 0));
      const used = new Set<number>();
      const sorted = (v: J): string => dump(sortAll(v), 0);
      const bk = b.map(sorted);
      a.forEach((x, i) => {
        const k = sorted(x);
        const j = bk.findIndex((y, n) => !used.has(n) && y === k);
        if (j >= 0) used.add(j);
        else res.push({ kind: "removed", path: `${path}[${i}]`, a: x });
      });
      b.forEach((x, j) => {
        if (!used.has(j)) res.push({ kind: "added", path: `${path}[${j}]`, b: x });
      });
      void bs;
      return res;
    }
    if (arrays !== "index" && arrays) {
      const key = arrays;
      const idx = (l: J[]) => new Map(l.map((x, i) => [isObj(x) ? dump(x[key] ?? null, 0) : String(i), x] as const));
      const ma = idx(a),
        mb = idx(b);
      for (const [k, v] of ma) {
        const w = mb.get(k);
        if (w === undefined) res.push({ kind: "removed", path: `${path}[${key}=${k}]`, a: v });
        else compare(v, w, arrays, `${path}[${key}=${k}]`, res, depth + 1);
      }
      for (const [k, w] of mb) if (!ma.has(k)) res.push({ kind: "added", path: `${path}[${key}=${k}]`, b: w });
      return res;
    }
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= a.length) res.push({ kind: "added", path: `${path}[${i}]`, b: b[i] });
      else if (i >= b.length) res.push({ kind: "removed", path: `${path}[${i}]`, a: a[i] });
      else compare(a[i], b[i], arrays, `${path}[${i}]`, res, depth + 1);
    }
    return res;
  }
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) {
      const p = /^[A-Za-z_]\w*$/.test(k) ? `${path}.${k}` : `${path}[${esc(k)}]`;
      if (!Object.hasOwn(b, k)) res.push({ kind: "removed", path: p, a: a[k] });
      else compare(a[k], b[k], arrays, p, res, depth + 1);
    }
    for (const k of Object.keys(b))
      if (!Object.hasOwn(a, k))
        res.push({ kind: "added", path: /^[A-Za-z_]\w*$/.test(k) ? `${path}.${k}` : `${path}[${esc(k)}]`, b: b[k] });
    return res;
  }
  if (!deepEqual(a, b)) res.push({ kind: "changed", path, a, b });
  return res;
}
const sortAll = (v: J): J =>
  Array.isArray(v)
    ? v.map(sortAll)
    : isObj(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sortAll(v[k])]),
        )
      : v;
const compareTool =
  (diffStyle: boolean): Fn =>
  (o) => {
    const a = readJson(o, "input", "the original JSON"),
      b = readJson(o, "input2", "the modified JSON");
    const ch = compare(
      a.value,
      b.value,
      (o.str("arrays", "index") ?? "index") === "key" ? (o.str("arrayKey", "id") ?? "id") : (o.str("arrays", "index") ?? "index"),
    );
    const full = o.bool("fullValues", false);
    const short = (v: J | undefined) => {
      const s = dump(v ?? null, 0);
      return !full && s.length > 80 ? s.slice(0, 77) + "..." : s;
    };
    const added = ch.filter((c) => c.kind === "added").length,
      removed = ch.filter((c) => c.kind === "removed").length,
      changed = ch.filter((c) => c.kind === "changed").length;
    if (!ch.length)
      return out(
        "No differences: both JSON documents have the same data" + (o.bool("ignoreOrder", true) ? " (key order is ignored)." : ".") + "\n",
        "diff.txt",
        { differences: 0 },
      );
    const lines = ch
      .slice(0, 2000)
      .map((c) =>
        c.kind === "added"
          ? `+ ${c.path}: ${short(c.b)}`
          : c.kind === "removed"
            ? `- ${c.path}: ${short(c.a)}`
            : `~ ${c.path}: ${short(c.a)} -> ${short(c.b)}`,
      );
    const head = diffStyle ? [] : [`Differences: ${ch.length}  (added ${added}, removed ${removed}, changed ${changed})`, ""];
    return out([...head, ...lines].join("\n") + "\n", "diff.txt", { differences: ch.length, added, removed, changed });
  };

// ---------------------------------------------------------------------------------------------- viewers
const treeViewer: Fn = (o) => {
  const { value } = readJson(o);
  const sortKeys = o.bool("sortKeys", false);
  const max = o.int("depth", 6, 1, 50) ?? 6;
  const lines: string[] = [];
  const go = (v: J, pad: string, label: string, d: number, last: boolean) => {
    const branch = d === 0 ? "" : last ? "└─ " : "├─ ";
    const t = typeOf(v);
    const sum = Array.isArray(v) ? `array [${v.length}]` : isObj(v) ? `object {${Object.keys(v).length}}` : `${t}  ${dump(v, 0)}`;
    lines.push(`${pad}${branch}${label}${label ? ": " : ""}${sum}`);
    if (lines.length > 5000) return;
    const childPad = pad + (d === 0 ? "" : last ? "   " : "│  ");
    if (d >= max && (Array.isArray(v) || isObj(v))) {
      if (Array.isArray(v) ? v.length : Object.keys(v).length) lines.push(`${childPad}└─ ... (deeper levels hidden)`);
      return;
    }
    if (Array.isArray(v)) v.forEach((x, i) => go(x, childPad, `[${i}]`, d + 1, i === v.length - 1));
    else if (isObj(v)) {
      const ks = Object.keys(v);
      if (sortKeys) ks.sort();
      ks.forEach((k, i) => go(v[k], childPad, k, d + 1, i === ks.length - 1));
    }
  };
  go(value, "", "$", 0, true);
  const more = lines.length > 5000;
  return out(lines.slice(0, 5000).join("\n") + (more ? "\n... (the tree was cut after 5000 lines)" : "") + "\n", "tree.txt", {
    lines: Math.min(lines.length, 5000),
  });
};
const tableViewer: Fn = (o) => {
  const { value } = readJson(o);
  const table = jsonTablePage(value, o);
  const { columns, rows, total, from, to, page, pages } = table;
  const cell = (row: Record<string, J>, column: string) => {
    const s = tableCell(row, column);
    return s.length > 40 ? s.slice(0, 37) + "..." : s;
  };
  const width = columns.map((c) => Math.min(40, Math.max(c.length, ...rows.map((r) => cell(r, c).length))));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(width[i])).join(" | ");
  const text = [line(columns), width.map((w) => "-".repeat(w)).join("-+-"), ...rows.map((r) => line(columns.map((c) => cell(r, c))))].join(
    "\n",
  );
  return out(`${text}\n\nRows ${from}-${to} of ${total} (page ${page} of ${pages})\n`, "table.txt", {
    rows: total,
    columns: columns.length,
    table,
  });
};
const graphViewer: Fn = (o) => {
  const { value } = readJson(o);
  const sortKeys = o.bool("sortKeys", false);
  const LIMIT = o.int("maxNodes", 300, 10, 1000) ?? 300;
  type N = { id: number; label: string; kind: string; depth: number; parent: number; y: number };
  const nodes: N[] = [];
  let truncated = false;
  const go = (v: J, label: string, depth: number, parent: number): number => {
    if (nodes.length >= LIMIT) {
      truncated = true;
      return -1;
    }
    const id = nodes.length;
    const kind = typeOf(v);
    nodes.push({
      id,
      label: `${label}${Array.isArray(v) ? ` [${v.length}]` : isObj(v) ? ` {${Object.keys(v).length}}` : `: ${dump(v, 0).slice(0, 22)}`}`,
      kind,
      depth,
      parent,
      y: 0,
    });
    if (Array.isArray(v)) v.forEach((x, i) => go(x, String(i), depth + 1, id));
    else if (isObj(v)) {
      const keys = Object.keys(v);
      if (sortKeys) keys.sort();
      for (const k of keys) go(v[k], k, depth + 1, id);
    }
    return id;
  };
  go(value, "root", 0, -1);
  let row = 0;
  const kids = new Map<number, number[]>();
  nodes.forEach((n) => {
    if (n.parent >= 0) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n.id]);
  });
  const place = (id: number): number => {
    const ch = kids.get(id) ?? [];
    if (!ch.length) {
      nodes[id].y = row++;
      return nodes[id].y;
    }
    const ys = ch.map(place);
    nodes[id].y = (ys[0] + ys[ys.length - 1]) / 2;
    return nodes[id].y;
  };
  place(0);
  const W = 200,
    H = 28,
    GX = 50,
    GY = 10;
  const maxD = Math.max(...nodes.map((n) => n.depth));
  const colour: Record<string, string> = {
    object: "#2563eb",
    array: "#7c3aed",
    string: "#059669",
    number: "#d97706",
    boolean: "#db2777",
    null: "#6b7280",
  };
  const x = (n: N) => 10 + n.depth * (W + GX),
    y = (n: N) => 10 + n.y * (H + GY);
  const xe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const edges = nodes
    .filter((n) => n.parent >= 0)
    .map((n) => {
      const p = nodes[n.parent];
      return `<path d="M${x(p) + W} ${y(p) + H / 2} C${x(p) + W + GX / 2} ${y(p) + H / 2} ${x(n) - GX / 2} ${y(n) + H / 2} ${x(n)} ${y(n) + H / 2}" fill="none" stroke="#9ca3af"/>`;
    });
  const boxes = nodes.map(
    (n) =>
      `<g><rect x="${x(n)}" y="${y(n)}" width="${W}" height="${H}" rx="6" fill="#fff" stroke="${colour[n.kind]}"/><text x="${x(n) + 8}" y="${y(n) + 18}" font-family="monospace" font-size="12" fill="${colour[n.kind]}">${xe(n.label.length > 28 ? n.label.slice(0, 27) + "…" : n.label)}</text></g>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${20 + (maxD + 1) * (W + GX)}" height="${20 + row * (H + GY)}" style="background:#fff">${edges.join("")}${boxes.join("")}</svg>`;
  return file(new TextEncoder().encode(svg), "graph.svg", "image/svg+xml", {
    nodes: nodes.length,
    ...(truncated ? { note: `Only the first ${LIMIT} nodes are drawn, so the picture stays readable.` } : {}),
  });
};

// ---------------------------------------------------------------------------------------------- data generators
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
const FIRST = ["Sok", "Dara", "Sophea", "Vannak", "Srey", "Chan", "Bopha", "Rithy", "Kosal", "Maly"],
  LAST = ["Chea", "Sok", "Lim", "Heng", "Meas", "Kong", "Ly", "Pich", "Tan", "Yim"],
  CITY = ["Phnom Penh", "Siem Reap", "Battambang", "Kampot", "Sihanoukville"],
  WORDS = "alpha bravo charlie delta echo foxtrot golf hotel india juliet".split(" ");
function genValue(kind: string, r: () => number, i: number): J {
  const pick = <T>(l: T[]) => l[Math.floor(r() * l.length)];
  switch (kind) {
    case "id":
      return i + 1;
    case "uuid": {
      const h = () => Math.floor(r() * 16).toString(16);
      return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, h);
    }
    case "name":
      return `${pick(FIRST)} ${pick(LAST)}`;
    case "first":
      return pick(FIRST);
    case "last":
      return pick(LAST);
    case "email":
      return `${pick(FIRST).toLowerCase()}.${pick(LAST).toLowerCase()}${Math.floor(r() * 100)}@example.com`;
    case "phone":
      return `+855 ${Math.floor(10 + r() * 90)} ${Math.floor(100 + r() * 900)} ${Math.floor(100 + r() * 900)}`;
    case "city":
      return pick(CITY);
    case "country":
      return "Cambodia";
    case "boolean":
      return r() > 0.5;
    case "int":
      return Math.floor(r() * 1000);
    case "float":
      return Math.round(r() * 100000) / 100;
    case "age":
      return 18 + Math.floor(r() * 60);
    case "date":
      return new Date(Date.UTC(2020, 0, 1) + Math.floor(r() * 5 * 365) * 86400000).toISOString().slice(0, 10);
    case "datetime":
      return new Date(Date.UTC(2020, 0, 1) + Math.floor(r() * 5 * 365 * 86400) * 1000).toISOString();
    case "word":
      return pick(WORDS);
    case "text":
      return Array.from({ length: 6 }, () => pick(WORDS)).join(" ");
    case "url":
      return `https://example.com/${pick(WORDS)}/${Math.floor(r() * 1000)}`;
    case "color":
      return (
        "#" +
        Math.floor(r() * 16777215)
          .toString(16)
          .padStart(6, "0")
      );
    default:
      throw E(
        "INVALID_FIELD_TYPE",
        `"${kind}" is not a field type. Use: id, uuid, name, first, last, email, phone, city, country, boolean, int, float, age, date, datetime, word, text, url, color.`,
      );
  }
}
const dataGen: Fn = (o) => {
  const spec = (o.str("fields", "id:id\nname:name\nemail:email\nage:age\nactive:boolean\ncity:city") ?? "")
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!spec.length) throw E("MISSING_OPTION", "Add at least one field, such as name:name.");
  const count = o.int("count", 10, 1, 10000) ?? 10;
  const startId = o.int("startId", 1, 0, 1000000000) ?? 1;
  const r = rng(o.int("seed", 1, 0, 2 ** 31) ?? 1);
  const defs = spec.map((s) => {
    const m = /^([^:]+):\s*(\w+)$/.exec(s);
    if (!m) throw E("INVALID_FIELD", `"${s}" should look like name:type, for example email:email.`);
    guardKey(m[1].trim());
    return [m[1].trim(), m[2]] as const;
  });
  const rows = Array.from({ length: count }, (_, i) =>
    Object.fromEntries(defs.map(([k, t]) => [k, genValue(t, r, t === "id" ? i + startId - 1 : i)])),
  );
  return out(dump(rows, indentOf(o)) + "\n", "data.json", { rows: count }, undefined, ["All values are invented sample data."]);
};
const randomData: Fn = (o) => {
  const { value } = readJson(o, "input", "an example JSON");
  const count = o.int("count", 5, 1, 5000) ?? 5;
  const startId = o.int("startId", 1, 0, 1000000000) ?? 1;
  const r = rng(o.int("seed", 1, 0, 2 ** 31) ?? 1);
  const mk = (v: J, key: string, i: number): J => {
    if (Array.isArray(v)) return v.length ? Array.from({ length: Math.max(1, v.length) }, () => mk(v[0], key, i)) : [];
    if (isObj(v)) return Object.fromEntries(Object.keys(v).map((k) => [k, mk(v[k], k, i)]));
    const k = key.toLowerCase();
    if (typeof v === "number")
      return /id$/.test(k)
        ? i + startId
        : Number.isInteger(v)
          ? Math.floor(r() * Math.max(10, Math.abs(v) * 2))
          : Math.round(r() * Math.max(10, Math.abs(v) * 2) * 100) / 100;
    if (typeof v === "boolean") return r() > 0.5;
    if (typeof v === "string")
      return /mail/.test(k) || /^[^@\s]+@[^@\s]+$/.test(v)
        ? genValue("email", r, i)
        : /phone|tel/.test(k)
          ? genValue("phone", r, i)
          : /name/.test(k)
            ? genValue("name", r, i)
            : /city/.test(k)
              ? genValue("city", r, i)
              : /^\d{4}-\d{2}-\d{2}T/.test(v)
                ? genValue("datetime", r, i)
                : /^\d{4}-\d{2}-\d{2}$/.test(v)
                  ? genValue("date", r, i)
                  : /url|link/.test(k)
                    ? genValue("url", r, i)
                    : genValue("word", r, i);
    return null;
  };
  const rows = Array.from({ length: count }, (_, i) => mk(Array.isArray(value) ? (value[0] ?? {}) : value, "", i));
  return out(dump(count === 1 ? rows[0] : rows, indentOf(o)) + "\n", "random.json", { rows: count }, undefined, [
    "All values are invented sample data that follow the shape of your example.",
  ]);
};

// ---------------------------------------------------------------------------------------------- redact / anonymize / canonical
const keyMatch = (names: string[], sensitive: boolean) => {
  if (sensitive) {
    const exact = new Set(names);
    return (k: string, path: string) => exact.has(k) || exact.has(path);
  }
  const set = new Set(names.map((n) => n.toLowerCase()));
  return (k: string, path: string) => set.has(k.toLowerCase()) || set.has(path.toLowerCase());
};
const redactor: Fn = (o) => {
  const { value } = readJson(o);
  const names = (o.str("fields", "", true) ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hit = keyMatch(names, o.bool("caseSensitive", false));
  const how = o.str("action", "replace") ?? "replace";
  let n = 0;
  const go = (v: J, path: string): J =>
    Array.isArray(v)
      ? v.map((x, i) => go(x, `${path}[${i}]`))
      : isObj(v)
        ? Object.fromEntries(
            Object.keys(v).flatMap((k) => {
              const p = path ? `${path}.${k}` : k;
              if (hit(k, p)) {
                n++;
                return how === "remove" ? [] : [[k, maskValue(v[k], how === "null" ? "null" : "redact")]];
              }
              return [[k, go(v[k], p)]];
            }),
          )
        : v;
  return out(dump(go(value, ""), indentOf(o)) + "\n", "redacted.json", { redacted: n });
};
function fnv(s: string, salt: string) {
  let h = 2166136261;
  for (const c of salt + s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
const anonymizer: Fn = (o) => {
  const { value } = readJson(o);
  const names = (o.str("fields", "", true) ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hit = keyMatch(names, o.bool("caseSensitive", false));
  const salt = o.str("salt", "") ?? "";
  let n = 0;
  const alias = (k: string, v: J): J => {
    n++;
    if (typeof v === "number") return fnv(String(v), salt) % 1_000_000;
    if (typeof v === "boolean" || v === null) return v;
    const s = String(v);
    const h = fnv(s, salt).toString(36);
    if (/^[^@\s]+@[^@\s]+$/.test(s)) return `user_${h}@example.com`;
    if (/name/i.test(k)) return `${FIRST[fnv(s, salt) % FIRST.length]} ${LAST[(fnv(s, salt) >>> 8) % LAST.length]}`;
    if (/^\+?[\d\s-]{7,}$/.test(s)) return "+855 " + String(fnv(s, salt)).padStart(9, "0").slice(0, 9);
    return `anon_${h}`;
  };
  const go = (v: J, k: string, path: string): J =>
    Array.isArray(v)
      ? v.map((x, i) => go(x, k, `${path}[${i}]`))
      : isObj(v)
        ? Object.fromEntries(Object.keys(v).map((c) => [c, go(v[c], c, path ? `${path}.${c}` : c)]))
        : hit(k, path)
          ? alias(k, v)
          : v;
  return out(dump(go(value, "", ""), indentOf(o)) + "\n", "anonymized.json", { replaced: n }, undefined, [
    "The same input always gives the same replacement, so links between records are kept. A short or guessable original value can still be found by trying values, so keep the salt private.",
  ]);
};
const canonicalizer: Fn = (o) => {
  const { value } = readJson(o);
  const canon = (v: J): string => {
    if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
    if (isObj(v))
      return `{${Object.keys(v)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canon(v[k])}`)
        .join(",")}}`;
    return JSON.stringify(v);
  };
  const t = canon(value);
  return out(t, "canonical.json", { bytes: bytes(t), size: sizeText(bytes(t)) }, undefined, [
    "Keys are sorted by their UTF-16 code units and numbers use the shortest JavaScript form, as in RFC 8785.",
  ]);
};

// ---------------------------------------------------------------------------------------------- array utilities
const arrayOf = (o: Opts): J[] => {
  const { value } = readJson(o);
  if (!Array.isArray(value)) throw E("NEED_ARRAY", 'This tool requires an array, such as [{"id":1}].');
  return value;
};
const pathVal = (x: J, p: string): J => {
  let cur: J | undefined = x;
  for (const s of splitPath(p)) cur = getAt(cur ?? null, [s]);
  return cur === undefined ? null : cur;
};
const paginate: Fn = (o) => {
  const items = arrayOf(o);
  if (o.bool("reverse", false)) items.reverse();
  const size = o.int("pageSize", 10, 1, 100000) ?? 10;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = o.int("page", 1, 1, 1e9) ?? 1;
  if (page > pages) throw E("PAGE_OUT_OF_RANGE", `There are only ${pages} page${pages > 1 ? "s" : ""} with ${size} items on each.`);
  const data = items.slice((page - 1) * size, page * size);
  const res: J = o.bool("meta", true)
    ? { data, page, pageSize: size, totalItems: items.length, totalPages: pages, hasNext: page < pages, hasPrevious: page > 1 }
    : data;
  return out(dump(res, indentOf(o)) + "\n", "page.json", { page, pages });
};
const groupBy: Fn = (o) => {
  const items = arrayOf(o);
  const key = (o.str("key", "", true) ?? "").trim();
  const r: JObj = Object.create(null) as JObj;
  for (const it of items) {
    const g = pathVal(it, key);
    if (g === null && o.bool("skipNull", false)) continue;
    const name = g === null ? "null" : typeof g === "object" ? dump(g, 0) : String(g);
    guardKey(name);
    if (!Array.isArray(r[name])) r[name] = [];
    (r[name] as J[]).push(it);
  }
  const res = o.str("output", "groups") === "counts" ? Object.fromEntries(Object.keys(r).map((k) => [k, (r[k] as J[]).length])) : plain(r);
  return out(dump(res, indentOf(o)) + "\n", "grouped.json", { groups: Object.keys(r).length });
};
const arrayFilter: Fn = (o) => {
  const items = arrayOf(o);
  const cond = (o.str("condition", "", true) ?? "").trim();
  const invert = o.bool("invert", false);
  const keep = items.filter((it) => {
    const r = evalExpr(cond, it, it);
    return invert === (r === null || r === false || r === 0 || r === "");
  });
  return out(dump(keep, indentOf(o)) + "\n", "filtered.json", { kept: keep.length, removed: items.length - keep.length }, undefined, [
    'In the condition, use field names directly, for example price > 10 && category == "book".',
  ]);
};
const aggregator: Fn = (o) => {
  const items = arrayOf(o);
  const field = (o.str("field", "") ?? "").trim();
  const by = (o.str("groupBy", "") ?? "").trim();
  const ops = (o.str("operations", "count,sum,avg,min,max") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const numericStrings = o.bool("numericStrings", false);
  const agg = (list: J[]): JObj => {
    const nums = field
      ? list
          .map((x) => {
            const v = pathVal(x, field);
            return numericStrings && typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : v;
          })
          .filter((v): v is number => typeof v === "number")
      : [];
    const r: JObj = {};
    for (const op of ops) {
      if (op === "count") r.count = list.length;
      else if (!field) throw E("MISSING_OPTION", "Enter the field to calculate, for example price.");
      else if (op === "sum") r.sum = nums.reduce((a, b) => a + b, 0);
      else if (op === "avg") r.avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      else if (op === "min") r.min = nums.length ? Math.min(...nums) : null;
      else if (op === "max") r.max = nums.length ? Math.max(...nums) : null;
      else throw E("INVALID_OPTION", `"${op}" is not an operation. Use count, sum, avg, min or max.`);
    }
    return r;
  };
  if (!by) return out(dump(agg(items), indentOf(o)) + "\n", "aggregate.json", { items: items.length });
  const groups = new Map<string, J[]>();
  for (const it of items) {
    const g = pathVal(it, by);
    const k = g === null ? "null" : String(g);
    guardKey(k);
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  return out(dump(Object.fromEntries([...groups].map(([k, l]) => [k, agg(l)])), indentOf(o)) + "\n", "aggregate.json", {
    groups: groups.size,
  });
};

export const ADVANCED_TOOLS: Record<string, Fn> = {
  "jsonpath-tester": jsonpathTool,
  "jmespath-tester": jmespathTool,
  "json-pointer-tester": pointerTool,
  "json-patch-generator": patchGenerate,
  "json-patch-apply": patchApply,
  "json-merge-patch": mergePatchTool,
  "json-query-editor": queryEditor,
  "json-expression-evaluator": expression,
  "json-data-generator": dataGen,
  "json-random-data-generator": randomData,
  "json-redactor": redactor,
  "json-anonymizer": anonymizer,
  "json-canonicalizer": canonicalizer,
  "json-array-pagination": paginate,
  "json-array-group-by": groupBy,
  "json-array-filter": arrayFilter,
  "json-array-aggregator": aggregator,
  "json-compare": compareTool(false),
  "json-diff": compareTool(true),
  "json-tree-viewer": treeViewer,
  "json-viewer": treeViewer,
  "json-table-viewer": tableViewer,
  "json-graph-viewer": graphViewer,
};
export { deepMerge, readText };
