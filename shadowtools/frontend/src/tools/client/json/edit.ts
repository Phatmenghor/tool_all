/* JSON Tools: formatting, validating, editing and inspecting (groups C of the category). Every engine is (options) -> result. */
import { jsonrepair } from "jsonrepair";
import { Opts } from "../shared/opts";
import { type TextOut } from "../shared/report";
import {
  E,
  J,
  JObj,
  bytes,
  deepEqual,
  depthOf,
  dump,
  indentOf,
  isObj,
  out,
  parseJson,
  plain,
  readJson,
  readText,
  sizeText,
  stringify,
  typeOf,
  walk,
  splitPath,
  lineCol,
  JsonSyntaxError,
} from "./core";

type Fn = (o: Opts) => TextOut | Promise<TextOut>;

const sortDeep = (v: J): J =>
  Array.isArray(v)
    ? v.map(sortDeep)
    : isObj(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sortDeep(v[k])]),
        )
      : v;
const countKeys = (v: J) => {
  let n = 0;
  walk(v, (x) => {
    if (isObj(x)) n += Object.keys(x).length;
  });
  return n;
};

// ---------------------------------------------------------------------------------------------- format / validate
const escapeUnicode = (text: string, o: Opts) =>
  o.bool("asciiOnly", false) ? text.replace(/[^\x00-\x7f]/g, (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0")) : text;

const format: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const minify = o.str("mode", "pretty") === "minify";
  const text = escapeUnicode(dump(value, minify ? 0 : indentOf(o), o.bool("sortKeys", false)), o);
  return out(
    text + "\n",
    minify ? "minified.json" : "formatted.json",
    { keys: countKeys(value), size: sizeText(bytes(text)) },
    undefined,
    warnings,
  );
};

const validate: Fn = (o) => {
  const text = readText(o, "input", "JSON");
  try {
    const { value, warnings } = parseJson(text);
    const lines = [
      `Valid JSON`,
      `Type: ${typeOf(value)}`,
      `Size: ${sizeText(bytes(text))}`,
      `Lines: ${text.split("\n").length}`,
      `Keys: ${countKeys(plain(value))}`,
      `Depth: ${depthOf(value)}`,
    ];
    for (const w of warnings) lines.push(`Warning: ${w}`);
    return out(lines.join("\n") + "\n", "validation.txt", { valid: true, warnings: warnings.length });
  } catch (e) {
    if (e instanceof JsonSyntaxError) {
      const bad = text.split("\n")[e.line - 1] ?? "";
      const pointer = " ".repeat(Math.max(0, e.col - 1)) + "^";
      return out(
        `Invalid JSON\n${e.message.replace(/^Invalid JSON at /, "Problem at ")}\n\n${e.line}: ${bad.slice(0, 200)}\n${" ".repeat(String(e.line).length + 2)}${pointer}\n`,
        "validation.txt",
        { valid: false, line: e.line, column: e.col },
      );
    }
    throw e;
  }
};

const repair: Fn = (o) => {
  const text = readText(o, "input", "the broken JSON");
  let fixed: string;
  try {
    fixed = jsonrepair(text);
  } catch (e) {
    throw E("CANNOT_REPAIR", `This text could not be repaired safely: ${e instanceof Error ? e.message : "unknown problem"}.`);
  }
  const value = parseJson(fixed).value;
  let note = "The text was already valid JSON, so nothing was changed.";
  try {
    parseJson(text);
  } catch (e) {
    note =
      e instanceof JsonSyntaxError
        ? `First problem found: line ${e.line}, column ${e.col} - ${e.message.replace(/^Invalid JSON at line \d+, column \d+: /, "")}.`
        : "The text was repaired.";
  }
  const same = (() => {
    try {
      return deepEqual(plain(parseJson(text).value), plain(value));
    } catch {
      return false;
    }
  })();
  const summary = same
    ? note
    : `${note}\nTypical repairs: missing quotes or commas, single quotes, comments, trailing commas and unclosed brackets. Check the result before you use it - uncertain values are not guessed.`;
  return out(dump(plain(value), indentOf(o), o.bool("sortKeys", false)) + "\n", "repaired.json", { repaired: !same }, undefined, [summary]);
};

// ---------------------------------------------------------------------------------------------- strings
const escape: Fn = (o) => {
  const t = o.str("input", "", false, null, 5_000_000) ?? "";
  if (!t) throw E("MISSING_OPTION", "Enter some text to continue.");
  const q = escapeUnicode(JSON.stringify(t), o);
  return out(o.bool("quotes", false) ? q : q.slice(1, -1), "escaped.txt", { characters: t.length });
};
const unescape: Fn = (o) => {
  const t = readText(o, "input", "an escaped JSON string").trim();
  const body = t.startsWith('"') && t.endsWith('"') && t.length > 1 ? t : `"${t}"`;
  try {
    const v = JSON.parse(body);
    if (typeof v !== "string") throw new Error();
    return out(v, "unescaped.txt", { characters: v.length });
  } catch {
    throw E("INVALID_ESCAPE", "This text has an escape sequence that is not valid (for example a lone backslash or a broken \\u code).");
  }
};
const stringifyTool: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const s = escapeUnicode(dump(value, 0, o.bool("sortKeys", false)), o);
  const text = o.str("mode", "string") === "literal" ? JSON.stringify(s) : s;
  return out(text, "stringified.txt", { characters: text.length }, undefined, warnings);
};
const parseTool: Fn = (o) => {
  const t = readText(o, "input", "a JSON string").trim();
  let inner: unknown;
  try {
    inner = JSON.parse(t);
  } catch {
    inner = t;
  }
  const src = typeof inner === "string" ? inner : t;
  const { value } = readJson(new Opts({ input: src }));
  return out(dump(value, indentOf(o), o.bool("sortKeys", false)) + "\n", "parsed.json", { type: typeOf(value) });
};

// ---------------------------------------------------------------------------------------------- sorting and cleaning
const stringComparator = (o: Opts) =>
  o.bool("naturalSort", false) ? new Intl.Collator(undefined, { numeric: true }).compare : (a: string, b: string) => a.localeCompare(b);

const sortKeys: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const desc = o.str("order", "asc") === "desc";
  const deep = o.bool("deep", true);
  const compare = stringComparator(o);
  const cmp = (a: string, b: string) => (desc ? compare(b, a) : compare(a, b));
  const go = (v: J, top: boolean): J =>
    Array.isArray(v)
      ? v.map((x) => go(x, false))
      : isObj(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort(cmp)
              .map((k) => [k, deep || top ? go(v[k], false) : v[k]]),
          )
        : v;
  const keyed = (v: J): J => go(v, true);
  return out(dump(keyed(value), indentOf(o)) + "\n", "sorted.json", {}, undefined, warnings);
};

const sortArray: Fn = (o) => {
  const { value } = readJson(o);
  if (!Array.isArray(value)) throw E("NEED_ARRAY", "This tool requires an array, such as [3, 1, 2] or a list of objects.");
  const by = (o.str("by", "") ?? "").trim();
  const desc = o.str("order", "asc") === "desc";
  const compare = stringComparator(o);
  const pick = (x: J): J => {
    if (!by) return x;
    let cur: J = x;
    for (const s of splitPath(by)) cur = isObj(cur) ? (cur[s] ?? null) : Array.isArray(cur) ? (cur[Number(s)] ?? null) : null;
    return cur;
  };
  const rank = (x: J) => ({ null: 0, boolean: 1, number: 2, string: 3, array: 4, object: 5 })[typeOf(x)];
  const cmp = (a: J, b: J) => {
    const x = pick(a),
      y = pick(b);
    const ra = rank(x),
      rb = rank(y);
    if (ra !== rb) return ra - rb;
    if (typeof x === "number" && typeof y === "number") return x - y;
    if (typeof x === "string" && typeof y === "string") return compare(x, y);
    return dump(x, 0).localeCompare(dump(y, 0));
  };
  const sorted = [...value].sort((a, b) => (desc ? -cmp(a, b) : cmp(a, b)));
  return out(dump(sorted, indentOf(o)) + "\n", "sorted.json", { items: sorted.length });
};

const dedupe: Fn = (o) => {
  const { value } = readJson(o);
  if (!Array.isArray(value)) throw E("NEED_ARRAY", "This tool requires an array, such as [1, 1, 2] or a list of objects.");
  const by = (o.str("by", "") ?? "").trim();
  const seen = new Set<string>();
  const keep: J[] = [];
  const last = o.bool("keepLast", false);
  if (last) value.reverse();
  for (const x of value) {
    let k: J = x;
    if (by && isObj(x)) {
      k = null;
      let cur: J = x;
      for (const s of splitPath(by)) cur = isObj(cur) ? (cur[s] ?? null) : null;
      k = cur;
    }
    const id = dump(sortDeep(k), 0);
    if (!seen.has(id)) {
      seen.add(id);
      keep.push(x);
    }
  }
  if (last) keep.reverse();
  return out(dump(keep, indentOf(o)) + "\n", "unique.json", {
    before: value.length,
    after: keep.length,
    removed: value.length - keep.length,
  });
};

const cleaner =
  (kind: "null" | "empty"): Fn =>
  (o) => {
    const { value } = readJson(o);
    let removed = 0;
    const blank = kind === "empty" && o.bool("blankStrings", false);
    const bad = (v: J) =>
      (blank && typeof v === "string" && !v.trim()) ||
      v === null ||
      (kind === "empty" && (v === "" || (Array.isArray(v) && v.length === 0) || (isObj(v) && Object.keys(v).length === 0)));
    const go = (v: J): J => {
      if (Array.isArray(v)) {
        const r = v.map(go).filter((x) => {
          if (bad(x) && o.bool("arrays", false)) {
            removed++;
            return false;
          }
          return true;
        });
        return r;
      }
      if (isObj(v)) {
        const r: JObj = {};
        for (const k of Object.keys(v)) {
          const c = go(v[k]);
          if (bad(c)) {
            removed++;
            continue;
          }
          r[k] = c;
        }
        return r;
      }
      return v;
    };
    return out(dump(go(value), indentOf(o)) + "\n", kind === "null" ? "no-nulls.json" : "no-empty.json", { removed });
  };

// ---------------------------------------------------------------------------------------------- merge / split
const isUnsafe = (k: string) => k === "__proto__" || k === "constructor" || k === "prototype";
export function deepMerge(a: J, b: J, arrays: "replace" | "concat" | "union"): J {
  if (isObj(a) && isObj(b)) {
    const r: JObj = {};
    for (const k of Object.keys(a)) Object.defineProperty(r, k, { value: a[k], enumerable: true, writable: true, configurable: true });
    for (const k of Object.keys(b))
      Object.defineProperty(r, k, {
        value: k in r ? deepMerge(r[k], b[k], arrays) : b[k],
        enumerable: true,
        writable: true,
        configurable: true,
      });
    return r;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (arrays === "concat") return [...a, ...b];
    if (arrays === "union") {
      const seen = new Set(a.map((x) => dump(x, 0)));
      return [...a, ...b.filter((x) => !seen.has(dump(x, 0)))];
    }
  }
  return b;
}
const merge: Fn = (o) => {
  const a = readJson(o, "input", "the first JSON");
  const b = readJson(o, "input2", "the second JSON");
  const m = deepMerge(a.value, b.value, (o.str("arrays", "replace") ?? "replace") as "replace");
  return out(dump(m, indentOf(o), o.bool("sortKeys", false)) + "\n", "merged.json", {}, undefined, [...a.warnings, ...b.warnings]);
};

const split: Fn = (o) => {
  const { value } = readJson(o);
  const mode = o.str("mode", "chunks") ?? "chunks";
  let parts: { name: string; value: J }[];
  if (mode === "keys") {
    if (!isObj(value)) throw E("NEED_OBJECT", "This tool requires an object to split by its keys.");
    parts = Object.keys(value).map((k) => ({ name: k, value: { [k]: value[k] } }));
  } else {
    if (!Array.isArray(value)) throw E("NEED_ARRAY", "This tool requires an array to split into parts.");
    const size = Math.max(1, o.int("size", 100, 1, 1_000_000) ?? 100);
    parts = [];
    for (let i = 0; i < value.length; i += size) parts.push({ name: `part-${parts.length + 1}`, value: value.slice(i, i + size) });
  }
  if (o.bool("jsonLines", false)) return out(parts.map((p) => dump(p.value, 0) + "\n").join(""), "split.jsonl", { parts: parts.length });
  const text = parts.map((p) => `// ${p.name}\n${dump(p.value, indentOf(o))}`).join("\n\n");
  return out(text + "\n", "split.txt", { parts: parts.length });
};

// ---------------------------------------------------------------------------------------------- flatten
export function flatten(v: J, sep: string, arrays: boolean): JObj {
  const r: JObj = {};
  const go = (x: J, p: string) => {
    if (isObj(x) && Object.keys(x).length) for (const k of Object.keys(x)) go(x[k], p ? p + sep + k : k);
    else if (arrays && Array.isArray(x) && x.length) x.forEach((c, i) => go(c, p ? `${p}${sep}${i}` : String(i)));
    else Object.defineProperty(r, p || "$", { value: x, enumerable: true, writable: true, configurable: true });
  };
  go(v, "");
  return r;
}
const flattenTool: Fn = (o) => {
  const { value } = readJson(o);
  const sep = o.str("separator", ".") ?? ".";
  return out(dump(flatten(value, sep, o.bool("arrays", true)), indentOf(o), o.bool("sortKeys", false)) + "\n", "flat.json", {});
};
const unflattenTool: Fn = (o) => {
  const { value } = readJson(o);
  if (!isObj(value)) throw E("NEED_OBJECT", 'This tool requires a flat object such as {"a.b": 1}.');
  const sep = o.str("separator", ".") ?? ".";
  const root: JObj = {};
  for (const key of Object.keys(value)) {
    const steps = key.split(sep);
    if (steps.some(isUnsafe)) throw E("UNSAFE_KEY", `The key "${key}" is not allowed because it could change how objects behave.`);
    let cur: J = root;
    steps.forEach((s, idx) => {
      const last = idx === steps.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(steps[idx + 1]) && o.bool("arrays", true);
      const holder = cur as JObj | J[];
      const slot: string | number = Array.isArray(holder) ? Number(s) : s;
      if (last) {
        (holder as JObj)[slot as string] = value[key];
        return;
      }
      const existing = (holder as JObj)[slot as string];
      if (existing === undefined || existing === null || typeof existing !== "object")
        (holder as JObj)[slot as string] = nextIsIndex ? [] : {};
      cur = (holder as JObj)[slot as string];
    });
  }
  return out(dump(root, indentOf(o), o.bool("sortKeys", false)) + "\n", "nested.json", {});
};

// ---------------------------------------------------------------------------------------------- search, rename, case
const searchReplace: Fn = (o) => {
  const { value } = readJson(o);
  const find = o.str("find", "", true) ?? "";
  const repl = o.str("replace", "") ?? "";
  const where = o.str("where", "values") ?? "values";
  const useRe = o.bool("regex", false);
  const flags = o.bool("firstOnly", false) ? "" : "g";
  let re: RegExp;
  try {
    re = new RegExp(useRe ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), o.bool("matchCase", false) ? flags : flags + "i");
  } catch {
    throw E("INVALID_REGEX", "The search pattern is not a valid regular expression.");
  }
  let count = 0;
  const sub = (s: string) =>
    s.replace(re, () => {
      count++;
      return repl;
    });
  const go = (v: J): J =>
    Array.isArray(v)
      ? v.map(go)
      : isObj(v)
        ? Object.fromEntries(Object.keys(v).map((k) => [where === "values" ? k : sub(k), where === "keys" ? go(v[k]) : go(v[k])]))
        : typeof v === "string" && where !== "keys"
          ? sub(v)
          : v;
  return out(dump(go(value), indentOf(o)) + "\n", "replaced.json", { replacements: count });
};

const renameKeys: Fn = (o) => {
  const { value } = readJson(o);
  const raw = readText(o, "map", "the key names to change, like old=new")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const map = new Map<string, string>();
  const shallow = o.bool("topLevelOnly", false);
  for (const line of raw) {
    const m = /^(.+?)\s*(?:=|->|=>|:)\s*(.+)$/.exec(line);
    if (!m) throw E("INVALID_MAP", `"${line}" is not in the form old=new.`);
    if (isUnsafe(m[2])) throw E("UNSAFE_KEY", `The name "${m[2]}" is not allowed.`);
    map.set(m[1], m[2]);
  }
  let count = 0;
  const go = (v: J): J =>
    Array.isArray(v)
      ? v.map(go)
      : isObj(v)
        ? Object.fromEntries(
            Object.keys(v).map((k) => {
              const n = map.get(k);
              if (n !== undefined) count++;
              return [n ?? k, shallow ? v[k] : go(v[k])];
            }),
          )
        : v;
  return out(dump(go(value), indentOf(o)) + "\n", "renamed.json", { renamed: count });
};

function words(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
const CASES: Record<string, (w: string[]) => string> = {
  camel: (w) => w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join(""),
  pascal: (w) => w.map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase()).join(""),
  snake: (w) => w.map((x) => x.toLowerCase()).join("_"),
  kebab: (w) => w.map((x) => x.toLowerCase()).join("-"),
  constant: (w) => w.map((x) => x.toUpperCase()).join("_"),
};
const caseTool: Fn = (o) => {
  const { value } = readJson(o);
  const style = CASES[o.str("style", "camel") ?? "camel"];
  if (!style) throw E("INVALID_OPTION", "Choose a key style.");
  const conv = (k: string) => {
    const w = words(k);
    return w.length ? style(w) : k;
  };
  const seen: string[] = [];
  const shallow = o.bool("topLevelOnly", false);
  const go = (v: J): J => {
    if (Array.isArray(v)) return v.map(go);
    if (isObj(v)) {
      const r: JObj = {};
      for (const k of Object.keys(v)) {
        const n = conv(k);
        if (n in r) seen.push(n);
        r[n] = shallow ? v[k] : go(v[k]);
      }
      return r;
    }
    return v;
  };
  return out(
    dump(go(value), indentOf(o)) + "\n",
    "cased.json",
    {},
    undefined,
    seen.length ? [`Two keys became "${seen[0]}" after the change, so one value replaced the other.`] : [],
  );
};

// ---------------------------------------------------------------------------------------------- measuring
const sizeCalc: Fn = (o) => {
  const text = readText(o, "input", "JSON");
  const { value } = parseJson(text);
  const min = dump(plain(value), 0);
  const pretty = dump(plain(value), 2);
  const gz = typeof CompressionStream !== "undefined" ? undefined : undefined;
  void gz;
  const lines = [
    `Input: ${sizeText(bytes(text))} (${bytes(text)} bytes)`,
    `Minified: ${sizeText(bytes(min))} (${bytes(min)} bytes)`,
    `Pretty (2 spaces): ${sizeText(bytes(pretty))} (${bytes(pretty)} bytes)`,
    `Characters: ${text.length}`,
    `Lines: ${text.split("\n").length}`,
    `Saved by minifying: ${Math.max(0, bytes(text) - bytes(min))} bytes`,
  ];
  return out(lines.join("\n") + "\n", "size.txt", { bytes: bytes(text), minifiedBytes: bytes(min) });
};

const stats = (v: J) => {
  const c = { objects: 0, arrays: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, keys: 0, values: 0 };
  const names = new Map<string, number>();
  walk(v, (x) => {
    c.values++;
    if (isObj(x)) {
      c.objects++;
      for (const k of Object.keys(x)) {
        c.keys++;
        names.set(k, (names.get(k) ?? 0) + 1);
      }
    } else if (Array.isArray(x)) c.arrays++;
    else if (typeof x === "string") c.strings++;
    else if (typeof x === "number") c.numbers++;
    else if (typeof x === "boolean") c.booleans++;
    else c.nulls++;
  });
  return { ...c, depth: depthOf(v), names };
};
const statistics: Fn = (o) => {
  const text = readText(o, "input", "JSON");
  const { value, warnings } = parseJson(text);
  const s = stats(plain(value));
  const min = dump(plain(value), 0);
  const lines = [
    `Root type: ${typeOf(value)}`,
    `Total values: ${s.values}`,
    `Objects: ${s.objects}`,
    `Arrays: ${s.arrays}`,
    `Keys: ${s.keys}`,
    `Strings: ${s.strings}`,
    `Numbers: ${s.numbers}`,
    `Booleans: ${s.booleans}`,
    `Null values: ${s.nulls}`,
    `Maximum depth: ${s.depth}`,
    `Input size: ${sizeText(bytes(text))}`,
    `Minified size: ${sizeText(bytes(min))}`,
  ];
  return out(lines.join("\n") + "\n", "statistics.txt", { values: s.values, depth: s.depth }, undefined, warnings);
};
const keyCounter: Fn = (o) => {
  const { value } = readJson(o);
  const s = stats(value);
  const rows = [...s.names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (o.bool("sortKeys", false)) rows.sort(([a], [b]) => a.localeCompare(b));
  const top = Math.min(rows.length, o.int("limit", 100, 1, 10000) ?? 100);
  const lines = [
    `Total keys: ${s.keys}`,
    `Different key names: ${rows.length}`,
    "",
    ...rows.slice(0, top).map(([k, n]) => `${String(n).padStart(6)}  ${k}`),
  ];
  return out(lines.join("\n") + "\n", "key-count.txt", { keys: s.keys, different: rows.length });
};
const arrayCounter: Fn = (o) => {
  const { value } = readJson(o);
  const lines: string[] = [];
  const skipEmpty = o.bool("skipEmpty", false);
  let n = 0;
  walk(value, (x, p) => {
    if (Array.isArray(x) && (!skipEmpty || x.length)) {
      n++;
      lines.push(`${String(x.length).padStart(6)}  ${p}`);
    }
  });
  if (!n) return out("No arrays were found in this JSON.\n", "array-count.txt", { arrays: 0 });
  return out(
    [
      `Arrays found: ${n}`,
      `Items in total: ${lines.reduce((a, l) => a + Number(l.trim().split(/\s+/)[0]), 0)}`,
      "",
      "Items  Path",
      ...lines.slice(0, 500),
    ].join("\n") + "\n",
    "array-count.txt",
    { arrays: n },
  );
};
const depthCalc: Fn = (o) => {
  const { value } = readJson(o);
  let deepest = "$",
    d = 0;
  const stack: [J, string, number][] = [[value, "$", 1]];
  while (stack.length) {
    const [x, p, lvl] = stack.pop()!;
    if (lvl > d) {
      d = lvl;
      deepest = p;
    }
    if (Array.isArray(x)) x.forEach((c, i) => stack.push([c, `${p}[${i}]`, lvl + 1]));
    else if (isObj(x)) for (const k of Object.keys(x)) stack.push([x[k], `${p}.${k}`, lvl + 1]);
  }
  return out(`Maximum depth: ${d}\nDeepest value at: ${deepest}\n`, "depth.txt", { depth: d });
};

const analyzer: Fn = (o) => {
  const { value } = readJson(o);
  const rows = new Map<string, Map<string, number>>();
  const add = (p: string, t: string) => {
    const m = rows.get(p) ?? new Map<string, number>();
    m.set(t, (m.get(t) ?? 0) + 1);
    rows.set(p, m);
  };
  const go = (v: J, p: string) => {
    add(p, typeOf(v));
    if (Array.isArray(v)) v.forEach((x) => go(x, `${p}[]`));
    else if (isObj(v)) for (const k of Object.keys(v)) go(v[k], p === "$" ? k : `${p}.${k}`);
  };
  go(value, "$");
  const lines = [...rows]
    .slice(0, 2000)
    .map(([p, m]) => `${p.padEnd(40)} ${[...m].map(([t, n]) => `${t}${n > 1 ? ` x${n}` : ""}`).join(" | ")}`);
  return out(["Path                                     Types", ...lines].join("\n") + "\n", "structure.txt", { paths: rows.size });
};

// ---------------------------------------------------------------------------------------------- extract / filter
const extractKeys: Fn = (o) => {
  const { value } = readJson(o);
  const mode = o.str("mode", "paths") ?? "paths";
  const set = new Set<string>();
  walk(value, (x, path) => {
    if (!isObj(x)) return;
    for (const key of Object.keys(x)) {
      const child = /^[A-Za-z_]\w*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;
      set.add(mode === "names" ? key : child.replace(/^\$\.?/, ""));
    }
  });
  const list = [...set];
  if (o.bool("sortKeys", false)) list.sort();
  return out(dump(list, indentOf(o)) + "\n", "keys.json", { keys: list.length });
};
const extractValues: Fn = (o) => {
  const { value } = readJson(o);
  const key = (o.str("key", "") ?? "").trim();
  const vals: J[] = [];
  if (key)
    walk(value, (x) => {
      if (isObj(x) && Object.hasOwn(x, key)) vals.push(x[key]);
    });
  else
    walk(value, (x) => {
      if (x === null || typeof x !== "object") vals.push(x);
    });
  const result = o.bool("skipNulls", false) ? vals.filter((v) => v !== null) : vals;
  return out(dump(result, indentOf(o)) + "\n", "values.json", { values: result.length });
};
const filterTool: Fn = (o) => {
  const { value } = readJson(o);
  const mode = o.str("mode", "keep") ?? "keep";
  const keys = (o.str("keys", "", true) ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const set = new Set(keys);
  const go = (v: J): J =>
    Array.isArray(v)
      ? v.map(go)
      : isObj(v)
        ? Object.fromEntries(
            Object.keys(v)
              .filter((k) => (mode === "keep" ? set.has(k) || (typeof v[k] === "object" && v[k] !== null) : !set.has(k)))
              .map((k) => [k, go(v[k])]),
          )
        : v;
  const pruned = (v: J): J =>
    Array.isArray(v)
      ? v.map(pruned)
      : isObj(v)
        ? Object.fromEntries(
            Object.keys(v)
              .filter((k) => !(mode === "keep" && !set.has(k) && typeof v[k] === "object" && v[k] !== null && !hasKeep(v[k], set)))
              .map((k) => [k, pruned(v[k])]),
          )
        : v;
  return out(dump(pruned(go(value)), indentOf(o)) + "\n", "filtered.json", {});
};
function hasKeep(v: J, keys: Set<string>): boolean {
  if (Array.isArray(v)) return v.some((x) => hasKeep(x, keys));
  if (isObj(v)) return Object.keys(v).some((k) => keys.has(k) || hasKeep(v[k], keys));
  return false;
}
const arrayToObject: Fn = (o) => {
  const { value } = readJson(o);
  if (!Array.isArray(value)) throw E("NEED_ARRAY", 'This tool requires an array, such as [{"id":1}].');
  const key = (o.str("key", "id") ?? "id").trim();
  const r: JObj = {};
  value.forEach((x, i) => {
    const k = key && isObj(x) && x[key] !== undefined ? String(x[key]) : String(i);
    if (isUnsafe(k)) throw E("UNSAFE_KEY", `The key "${k}" is not allowed.`);
    if (k in r) throw E("DUPLICATE_KEY", `Two items have the same ${key} "${k}", so they cannot become keys.`);
    r[k] = o.bool("removeKey", false) && isObj(x) ? Object.fromEntries(Object.entries(x).filter(([name]) => name !== key)) : x;
  });
  return out(dump(r, indentOf(o)) + "\n", "object.json", { keys: value.length });
};
const objectToArray: Fn = (o) => {
  const { value } = readJson(o);
  if (!isObj(value)) throw E("NEED_OBJECT", 'This tool requires an object, such as {"a": 1}.');
  const kn = o.str("keyName", "key") ?? "key";
  const mode = o.str("mode", "values") ?? "values";
  const keys = Object.keys(value);
  if (o.bool("sortKeys", false)) keys.sort();
  const arr: J[] = keys.map((k) =>
    mode === "entries"
      ? { [kn]: k, value: value[k] }
      : mode === "keys"
        ? k
        : isObj(value[k]) && mode === "values" && o.bool("addKey", false)
          ? { [kn]: k, ...(value[k] as JObj) }
          : value[k],
  );
  return out(dump(arr, indentOf(o)) + "\n", "array.json", { items: arr.length });
};

// ---------------------------------------------------------------------------------------------- masking
const SENSITIVE =
  /pass(word|wd)?|secret|token|api[-_]?key|auth|credential|private[-_]?key|card|account|iban|ssn|passport|national[-_]?id|id[-_]?number/i;
export function maskValue(v: J, how: string): J {
  if (v === null || typeof v === "boolean") return v;
  if (how === "null") return null;
  if (how === "redact") return "[REDACTED]";
  const s = String(v);
  const email = /^([^@\s]{1,2})[^@\s]*(@.+)$/.exec(s);
  if (email) return `${email[1]}***${email[2]}`;
  if (s.length <= 4) return "*".repeat(s.length);
  return s.slice(0, 2) + "*".repeat(Math.min(12, s.length - 4)) + s.slice(-2);
}
const maskTool: Fn = (o) => {
  const { value } = readJson(o);
  const how = o.str("style", "partial") ?? "partial";
  const extra = new Set(
    (o.str("fields", "") ?? "")
      .split(/[,\n]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const patterns = o.bool("patterns", true);
  let count = 0;
  const go = (v: J, key: string): J => {
    if (Array.isArray(v)) return v.map((x) => go(x, key));
    if (isObj(v)) return Object.fromEntries(Object.keys(v).map((k) => [k, go(v[k], k)]));
    const hit =
      extra.has(key.toLowerCase()) ||
      SENSITIVE.test(key) ||
      (patterns &&
        typeof v === "string" &&
        (/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(v) || /^\+?\d[\d\s-]{7,}$/.test(v) || /^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(v)));
    if (hit && v !== null) {
      count++;
      return maskValue(v, how);
    }
    return v;
  };
  return out(dump(go(value, ""), indentOf(o)) + "\n", "masked.json", { masked: count }, undefined, [
    "Automatic masking may not find every sensitive value. Check the result before you share it.",
  ]);
};

export const EDIT_TOOLS: Record<string, Fn> = {
  "json-editor": format,
  "json-beautifier": format,
  "json-validator": validate,
  "json-repair": repair,
  "json-escape": escape,
  "json-unescape": unescape,
  "json-stringify": stringifyTool,
  "json-parse": parseTool,
  "json-sort-keys": sortKeys,
  "json-sort-array": sortArray,
  "json-remove-duplicates": dedupe,
  "json-remove-null-values": cleaner("null"),
  "json-remove-empty-fields": cleaner("empty"),
  "json-merge": merge,
  "json-split": split,
  "json-flatten": flattenTool,
  "json-unflatten": unflattenTool,
  "json-search-replace": searchReplace,
  "json-key-renamer": renameKeys,
  "json-case-converter": caseTool,
  "json-size-calculator": sizeCalc,
  "json-mask-sensitive-data": maskTool,
  "json-filter": filterTool,
  "json-key-extractor": extractKeys,
  "json-value-extractor": extractValues,
  "json-array-to-object": arrayToObject,
  "json-object-to-array": objectToArray,
  "json-structure-analyzer": analyzer,
  "json-statistics": statistics,
  "json-key-counter": keyCounter,
  "json-array-counter": arrayCounter,
  "json-depth-calculator": depthCalc,
};
export { stringify, lineCol, sortDeep };
