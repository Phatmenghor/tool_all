/* JSON Tools: object & key/value transformation engines (pick, omit, swap, prefix/suffix, types, nulls, defaults, paths, replace, map, pivot, unpivot). */
import { Opts } from "../shared/opts";
import { TextOut } from "../shared/report";
import { E, J, JObj, dump, indentOf, isObj, out, parseJson, plain, readJson, splitPath, typeOf } from "./core";

type Fn = (o: Opts) => TextOut;

const hasOwn = (obj: JObj, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

const setProp = (obj: JObj, key: string, value: J): void => {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
};

function cloneJson(v: J): J {
  if (Array.isArray(v)) return v.map(cloneJson);
  if (isObj(v)) {
    const o: JObj = {};
    for (const k of Object.keys(v)) setProp(o, k, cloneJson(v[k]));
    return o;
  }
  return v;
}

function safeDeepEqual(a: J, b: J): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => safeDeepEqual(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => hasOwn(b, k) && safeDeepEqual(a[k], b[k]));
  }
  return false;
}

function parseKeyList(raw: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(/[,\r\n]+/)) {
    const k = part.trim();
    if (k && !seen.has(k)) {
      seen.add(k);
      list.push(k);
    }
  }
  return list;
}

function getByPath(root: J, steps: string[]): { found: boolean; value: J } {
  let cur: J = root;
  for (const step of steps) {
    if (Array.isArray(cur)) {
      if (!/^\d+$/.test(step)) return { found: false, value: null };
      const idx = Number(step);
      if (idx < 0 || idx >= cur.length) return { found: false, value: null };
      cur = cur[idx];
    } else if (isObj(cur) && hasOwn(cur, step)) {
      cur = cur[step];
    } else {
      return { found: false, value: null };
    }
  }
  return { found: true, value: cur };
}

function setByPath(root: JObj, steps: string[], value: J): void {
  if (steps.length === 0) return;
  let cur: JObj = root;
  for (let i = 0; i < steps.length - 1; i++) {
    const step = steps[i];
    if (!hasOwn(cur, step) || !isObj(cur[step])) {
      setProp(cur, step, {});
    }
    cur = cur[step] as JObj;
  }
  setProp(cur, steps[steps.length - 1], value);
}

function deleteByPath(root: J, steps: string[], pruneEmpty = false): boolean {
  if (steps.length === 0 || !isObj(root)) return false;
  const [head, ...rest] = steps;
  if (!hasOwn(root, head)) return false;
  if (rest.length === 0) {
    delete root[head];
    return true;
  }
  const child = root[head];
  if (!isObj(child)) return false;
  const deleted = deleteByPath(child, rest, pruneEmpty);
  if (deleted && pruneEmpty && Object.keys(child).length === 0) {
    delete root[head];
  }
  return deleted;
}

function toKeyString(v: J): string {
  if (v === null) return "null";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return dump(v, 0);
}

// ---------------------------------------------------------------------------------------------- 1. json-object-pick
const objectPick: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as {"id": 1, "name": "Sok"}.');
  }
  const keys = parseKeyList(o.str("keys", "") ?? "");
  if (!keys.length) throw E("MISSING_OPTION", "Enter at least one key to pick, separated by commas.");
  const recursive = o.bool("recursive", false);
  const missing = o.choice("missing", ["skip", "null", "error"] as const, "skip");
  const keySet = new Set(keys);
  let picked = 0;

  const pickRecursive = (v: J): { hit: boolean; value: J } => {
    if (Array.isArray(v)) {
      const outArr: J[] = [];
      let anyHit = false;
      for (const item of v) {
        if (isObj(item) || Array.isArray(item)) {
          const sub = pickRecursive(item);
          if (sub.hit) {
            outArr.push(sub.value);
            anyHit = true;
          }
        }
      }
      return { hit: anyHit, value: outArr };
    }
    if (!isObj(v)) return { hit: false, value: v };
    const res: JObj = {};
    let anyHit = false;
    for (const k of Object.keys(v)) {
      if (keySet.has(k)) {
        setProp(res, k, cloneJson(v[k]));
        picked++;
        anyHit = true;
      } else if (isObj(v[k]) || Array.isArray(v[k])) {
        const sub = pickRecursive(v[k]);
        if (sub.hit) {
          setProp(res, k, sub.value);
          anyHit = true;
        }
      }
    }
    return { hit: anyHit, value: res };
  };

  const pickObject = (obj: JObj): JObj => {
    if (recursive) return pickRecursive(obj).value as JObj;
    const res: JObj = {};
    for (const rawKey of keys) {
      if (hasOwn(obj, rawKey)) {
        setProp(res, rawKey, cloneJson(obj[rawKey]));
        picked++;
        continue;
      }
      const steps = splitPath(rawKey);
      const hit = steps.length > 1 ? getByPath(obj, steps) : { found: false, value: null as J };
      if (hit.found) {
        setByPath(res, steps, cloneJson(hit.value));
        picked++;
      } else if (missing === "null") {
        if (steps.length > 1) setByPath(res, steps, null);
        else setProp(res, rawKey, null);
        picked++;
      } else if (missing === "error") {
        throw E("KEY_NOT_FOUND", `The key "${rawKey}" was not found.`);
      }
    }
    return res;
  };

  const result: J = recursive
    ? Array.isArray(value)
      ? value.map((item) => (isObj(item) ? pickObject(item) : Array.isArray(item) ? pickRecursive(item).value : cloneJson(item)))
      : pickObject(value)
    : Array.isArray(value)
      ? value.map((item) => (isObj(item) ? pickObject(item) : cloneJson(item)))
      : pickObject(value);

  return out(dump(result, indentOf(o)) + "\n", "picked.json", { picked }, undefined, warnings);
};

// ---------------------------------------------------------------------------------------------- 2. json-object-omit
const objectOmit: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as {"id": 1, "password": "secret"}.');
  }
  const keys = parseKeyList(o.str("keys", "") ?? "");
  if (!keys.length) throw E("MISSING_OPTION", "Enter at least one key to omit, separated by commas.");
  const recursive = o.bool("recursive", true);
  const caseSensitive = o.bool("caseSensitive", true);
  const norm = (k: string) => (caseSensitive ? k : k.toLowerCase());
  const exactSet = new Set(keys.map(norm));
  const pathSteps = keys
    .map((k) => splitPath(k))
    .filter((steps) => steps.length > 1);
  let removed = 0;

  const stripPaths = (obj: JObj): void => {
    for (const steps of pathSteps) {
      if (caseSensitive) {
        if (deleteByPath(obj, steps, false)) removed++;
      } else {
        const resolveAndDelete = (cur: JObj, idx: number): boolean => {
          const target = norm(steps[idx]);
          let hit = false;
          for (const k of Object.keys(cur)) {
            if (norm(k) !== target) continue;
            if (idx === steps.length - 1) {
              delete cur[k];
              removed++;
              hit = true;
            } else if (isObj(cur[k])) {
              if (resolveAndDelete(cur[k] as JObj, idx + 1)) hit = true;
            }
          }
          return hit;
        };
        resolveAndDelete(obj, 0);
      }
    }
  };

  const omitObj = (v: J, deep: boolean): J => {
    if (Array.isArray(v)) return deep ? v.map((x) => omitObj(x, true)) : v.map(cloneJson);
    if (!isObj(v)) return v;
    const res: JObj = {};
    for (const k of Object.keys(v)) {
      if (exactSet.has(norm(k))) {
        removed++;
        continue;
      }
      setProp(res, k, deep ? omitObj(v[k], true) : cloneJson(v[k]));
    }
    stripPaths(res);
    return res;
  };

  const result: J = recursive
    ? omitObj(value, true)
    : Array.isArray(value)
      ? value.map((item) => (isObj(item) ? omitObj(item, false) : cloneJson(item)))
      : omitObj(value, false);

  return out(dump(result, indentOf(o)) + "\n", "omitted.json", { removed }, undefined, warnings);
};

// ---------------------------------------------------------------------------------------------- 3. json-key-value-swap
const keyValueSwap: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as {"en": "English", "km": "Khmer"}.');
  }
  const duplicates = o.choice("duplicates", ["last", "first", "array", "error"] as const, "last");
  const nonPrimitive = o.choice("nonPrimitive", ["stringify", "skip", "error"] as const, "stringify");
  const recursive = o.bool("recursive", false);
  const extraWarnings: string[] = [];
  let swapped = 0;
  let collisions = 0;

  const swapObj = (obj: JObj): JObj => {
    const res: JObj = {};
    const addEntry = (newKey: string, newVal: J) => {
      if (duplicates === "array") {
        if (hasOwn(res, newKey)) {
          collisions++;
          (res[newKey] as J[]).push(newVal);
        } else {
          setProp(res, newKey, [newVal]);
        }
        swapped++;
        return;
      }
      if (hasOwn(res, newKey)) {
        collisions++;
        if (duplicates === "error") {
          throw E("DUPLICATE_KEY", `Duplicate value "${newKey}" cannot become a unique key.`);
        }
        if (duplicates === "first") {
          extraWarnings.push(`Duplicate value "${newKey}" was skipped because the first key was kept.`);
          return;
        }
        extraWarnings.push(`Duplicate value "${newKey}" replaced an earlier key.`);
      }
      setProp(res, newKey, newVal);
      swapped++;
    };

    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (isObj(v)) {
        if (recursive) {
          if (hasOwn(res, k)) {
            collisions++;
            extraWarnings.push(`Nested key "${k}" collided with a swapped key.`);
          }
          setProp(res, k, swapObj(v));
          continue;
        }
        if (nonPrimitive === "skip") continue;
        if (nonPrimitive === "error") throw E("INVALID_VALUE", `The value at key "${k}" is an object and cannot be used as a key.`);
        addEntry(dump(v, 0), k);
      } else if (Array.isArray(v)) {
        if (recursive) {
          if (hasOwn(res, k)) {
            collisions++;
            extraWarnings.push(`Nested key "${k}" collided with a swapped key.`);
          }
          setProp(
            res,
            k,
            v.map((item) => (isObj(item) ? swapObj(item) : cloneJson(item))),
          );
          continue;
        }
        if (nonPrimitive === "skip") continue;
        if (nonPrimitive === "error") throw E("INVALID_VALUE", `The value at key "${k}" is an array and cannot be used as a key.`);
        addEntry(dump(v, 0), k);
      } else {
        addEntry(toKeyString(v), k);
      }
    }
    return res;
  };

  const result: J = Array.isArray(value)
    ? value.map((item) => (isObj(item) ? swapObj(item) : cloneJson(item)))
    : swapObj(value);

  return out(dump(result, indentOf(o)) + "\n", "swapped.json", { swapped, collisions }, undefined, [...warnings, ...extraWarnings]);
};

// ---------------------------------------------------------------------------------------------- 4. json-key-prefix
const keyPrefix: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const prefix = o.str("prefix", "") ?? "";
  const suffix = o.str("suffix", "") ?? "";
  const mode = o.choice("mode", ["add", "remove"] as const, "add");
  const recursive = o.bool("recursive", true);
  const skipExisting = o.bool("skipExisting", false);
  const extraWarnings: string[] = [];
  let renamed = 0;

  const transformKey = (k: string): string => {
    let next = k;
    if (mode === "add") {
      if (prefix && (!skipExisting || !next.startsWith(prefix))) next = prefix + next;
      if (suffix && (!skipExisting || !next.endsWith(suffix))) next = next + suffix;
    } else {
      if (prefix && next.startsWith(prefix)) next = next.slice(prefix.length);
      if (suffix && next.endsWith(suffix)) next = next.slice(0, next.length - suffix.length);
    }
    if (next !== k) renamed++;
    return next;
  };

  const go = (v: J, deep: boolean): J => {
    if (Array.isArray(v)) return deep ? v.map((x) => go(x, true)) : v.map(cloneJson);
    if (!isObj(v)) return v;
    const res: JObj = {};
    for (const k of Object.keys(v)) {
      const nextKey = transformKey(k);
      if (hasOwn(res, nextKey)) {
        extraWarnings.push(`Two keys became "${nextKey}" after the change, so one value replaced the other.`);
      }
      setProp(res, nextKey, deep ? go(v[k], true) : cloneJson(v[k]));
    }
    return res;
  };

  const result: J = recursive
    ? go(value, true)
    : Array.isArray(value)
      ? value.map((item) => (isObj(item) ? go(item, false) : cloneJson(item)))
      : go(value, false);

  return out(dump(result, indentOf(o)) + "\n", "prefixed.json", { renamed }, undefined, [...warnings, ...extraWarnings]);
};

// ---------------------------------------------------------------------------------------------- 5. json-type-converter
const STRICT_JSON_NUM = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const LOOSE_NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const INT_STR = /^[+-]?\d+$/;

const typeConverter: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const mode = o.choice("mode", ["auto", "toString", "toNumber", "toBoolean"] as const, "auto");
  const fields = new Set(parseKeyList(o.str("fields", "") ?? ""));
  const recursive = o.bool("recursive", true);
  const preserveLargeIntegers = o.bool("preserveLargeIntegers", true);
  const extraWarnings: string[] = [];
  let converted = 0;

  const parseNumStr = (s: string, strict: boolean): J => {
    const trimmed = s.trim();
    if (!(strict ? STRICT_JSON_NUM : LOOSE_NUM).test(trimmed)) return s;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return s;
    if (INT_STR.test(trimmed) && !Number.isSafeInteger(n)) {
      if (preserveLargeIntegers) {
        extraWarnings.push(`Kept "${trimmed}" as a string because it is larger than JavaScript's safe integer limit.`);
        return s;
      }
      extraWarnings.push(`The integer "${trimmed}" exceeds JavaScript's safe integer limit and lost precision when converted.`);
    }
    converted++;
    return n;
  };

  const convertPrimitive = (v: J): J => {
    if (mode === "auto") {
      if (typeof v !== "string") return v;
      const t = v.trim();
      if (t === "true") {
        converted++;
        return true;
      }
      if (t === "false") {
        converted++;
        return false;
      }
      if (t === "null") {
        converted++;
        return null;
      }
      return parseNumStr(v, true);
    }
    if (mode === "toString") {
      if (typeof v === "number" || typeof v === "boolean") {
        converted++;
        return String(v);
      }
      return v;
    }
    if (mode === "toNumber") {
      if (typeof v === "string") return parseNumStr(v, false);
      if (typeof v === "boolean") {
        converted++;
        return v ? 1 : 0;
      }
      return v;
    }
    // toBoolean
    if (typeof v === "string") {
      const t = v.trim().toLowerCase();
      if (t === "true" || t === "1" || t === "yes" || t === "on") {
        converted++;
        return true;
      }
      if (t === "false" || t === "0" || t === "no" || t === "off") {
        converted++;
        return false;
      }
      return v;
    }
    if (typeof v === "number") {
      converted++;
      return v !== 0;
    }
    return v;
  };

  const shouldConvert = (key: string | null): boolean => fields.size === 0 || (key !== null && fields.has(key));

  const go = (v: J, key: string | null, depth: number): J => {
    if (Array.isArray(v)) {
      if (!recursive && depth > 0) return cloneJson(v);
      return v.map((item) => go(item, key, depth + 1));
    }
    if (isObj(v)) {
      if (!recursive && depth > 1) return cloneJson(v);
      const res: JObj = {};
      for (const k of Object.keys(v)) {
        const child = v[k];
        if (!recursive && (isObj(child) || Array.isArray(child))) {
          setProp(res, k, cloneJson(child));
        } else {
          setProp(res, k, go(child, k, depth + 1));
        }
      }
      return res;
    }
    return shouldConvert(key) ? convertPrimitive(v) : v;
  };

  const result = go(value, null, 0);
  return out(dump(result, indentOf(o)) + "\n", "converted.json", { converted }, undefined, [...warnings, ...extraWarnings]);
};

// ---------------------------------------------------------------------------------------------- 6. json-null-value-replacer
const nullValueReplacer: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const rawReplacement = o.raw.replacement === undefined || o.raw.replacement === null ? "" : String(o.raw.replacement);
  if (rawReplacement.length > 200_000) throw E("INVALID_OPTION", "Replacement value is too long.");
  const parseAsJson = o.bool("parseAsJson", false);
  const replaceEmptyStrings = o.bool("replaceEmptyStrings", false);
  const replaceWhitespaceStrings = o.bool("replaceWhitespaceStrings", false);
  const replaceEmptyArrays = o.bool("replaceEmptyArrays", false);
  const replaceEmptyObjects = o.bool("replaceEmptyObjects", false);
  const recursive = o.bool("recursive", true);
  const inArrays = o.bool("inArrays", true);

  let replacement: J = rawReplacement;
  const extraWarnings: string[] = [];
  if (parseAsJson) {
    if (!rawReplacement.trim()) {
      throw E("INVALID_OPTION", 'Enter a valid JSON replacement value such as 0, false, "" or [].');
    }
    const parsed = parseJson(rawReplacement);
    replacement = plain(parsed.value);
    extraWarnings.push(...parsed.warnings);
  }

  const isMatch = (v: J): boolean => {
    if (v === null) return true;
    if (typeof v === "string") {
      if (replaceEmptyStrings && v === "") return true;
      if (replaceWhitespaceStrings && v.trim() === "") return true;
    }
    if (replaceEmptyArrays && Array.isArray(v) && v.length === 0) return true;
    if (replaceEmptyObjects && isObj(v) && Object.keys(v).length === 0) return true;
    return false;
  };

  let replaced = 0;

  const go = (v: J, depth: number, fromArray: boolean): J => {
    if ((!fromArray || inArrays) && isMatch(v)) {
      replaced++;
      return cloneJson(replacement);
    }
    if (Array.isArray(v)) {
      if (!recursive && depth > 0) return cloneJson(v);
      return v.map((item) => go(item, depth + 1, true));
    }
    if (isObj(v)) {
      if (!recursive && depth > 1) return cloneJson(v);
      const res: JObj = {};
      for (const k of Object.keys(v)) {
        const child = v[k];
        if (isMatch(child)) {
          replaced++;
          setProp(res, k, cloneJson(replacement));
        } else if (!recursive) {
          setProp(res, k, cloneJson(child));
        } else {
          setProp(res, k, go(child, depth + 1, false));
        }
      }
      return res;
    }
    return v;
  };

  const result = go(value, 0, false);
  return out(dump(result, indentOf(o)) + "\n", "replaced-nulls.json", { replaced }, undefined, [...warnings, ...extraWarnings]);
};

// ---------------------------------------------------------------------------------------------- 7. json-default-value-injector
const defaultValueInjector: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as {"name": "Sok"}.');
  }
  const defaultsRaw = o.str("defaults", "") ?? "";
  if (!defaultsRaw.trim()) {
    throw E("MISSING_OPTION", 'Enter a JSON object of defaults, such as {"role": "member"}.');
  }
  const parsedDefaults = parseJson(defaultsRaw);
  const defaultsVal = plain(parsedDefaults.value);
  if (!isObj(defaultsVal)) {
    throw E("INVALID_OPTION", 'Defaults must be a JSON object, such as {"role": "member"}.');
  }
  const replaceNulls = o.bool("replaceNulls", true);
  const replaceEmptyStrings = o.bool("replaceEmptyStrings", false);
  const deep = o.bool("deep", true);
  let injected = 0;

  const injectObj = (target: JObj, defs: JObj): JObj => {
    const res = cloneJson(target) as JObj;
    for (const k of Object.keys(defs)) {
      const defVal = defs[k];
      if (!hasOwn(res, k)) {
        setProp(res, k, cloneJson(defVal));
        injected++;
      } else {
        const cur = res[k];
        const needsFill = (replaceNulls && cur === null) || (replaceEmptyStrings && cur === "");
        if (needsFill) {
          setProp(res, k, cloneJson(defVal));
          injected++;
        } else if (deep && isObj(cur) && isObj(defVal)) {
          setProp(res, k, injectObj(cur, defVal));
        }
      }
    }
    return res;
  };

  const result: J = Array.isArray(value)
    ? value.map((item) => (isObj(item) ? injectObj(item, defaultsVal) : cloneJson(item)))
    : injectObj(value, defaultsVal);

  return out(dump(result, indentOf(o)) + "\n", "with-defaults.json", { injected }, undefined, [...warnings, ...parsedDefaults.warnings]);
};

// ---------------------------------------------------------------------------------------------- 8. json-key-path-extractor
const SIMPLE_IDENT = /^[A-Za-z_]\w*$/;

type PathStep = { kind: "key"; key: string } | { kind: "index"; index: number } | { kind: "wildcard" };

function formatPathSteps(steps: PathStep[], format: "dot" | "jsonpath" | "pointer"): string {
  if (format === "pointer") {
    return (
      "/" +
      steps
        .map((s) => {
          const raw = s.kind === "key" ? s.key : s.kind === "index" ? String(s.index) : "*";
          return raw.replace(/~/g, "~0").replace(/\//g, "~1");
        })
        .join("/")
    );
  }
  let outStr = format === "jsonpath" ? "$" : "";
  for (const step of steps) {
    if (step.kind === "index") {
      outStr += `[${step.index}]`;
    } else if (step.kind === "wildcard") {
      outStr += "[*]";
    } else if (SIMPLE_IDENT.test(step.key)) {
      outStr += outStr ? `.${step.key}` : step.key;
    } else {
      outStr += `[${JSON.stringify(step.key)}]`;
    }
  }
  return outStr;
}

const keyPathExtractor: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const format = o.choice("format", ["dot", "jsonpath", "pointer"] as const, "dot");
  const leafOnly = o.bool("leafOnly", false);
  const arrayMode = o.choice("arrayMode", ["index", "wildcard"] as const, "index");
  const outputFormat = o.choice("outputFormat", ["lines", "json", "withTypes"] as const, "lines");
  const sort = o.bool("sort", false);

  const entries: { path: string; type: string }[] = [];
  const seenTypes = new Map<string, Set<string>>();
  const orderedPaths: string[] = [];

  const record = (steps: PathStep[], val: J) => {
    const p = formatPathSteps(steps, format);
    const t = typeOf(val);
    if (arrayMode === "wildcard") {
      let types = seenTypes.get(p);
      if (!types) {
        types = new Set<string>();
        seenTypes.set(p, types);
        orderedPaths.push(p);
      }
      types.add(t);
    } else {
      entries.push({ path: p, type: t });
    }
  };

  const visit = (v: J, steps: PathStep[]) => {
    if (isObj(v)) {
      const ks = Object.keys(v);
      if (steps.length > 0 && (!leafOnly || ks.length === 0)) {
        record(steps, v);
      }
      for (const k of ks) {
        visit(v[k], [...steps, { kind: "key", key: k }]);
      }
    } else if (Array.isArray(v)) {
      if (steps.length > 0 && (!leafOnly || v.length === 0)) {
        record(steps, v);
      }
      v.forEach((item, idx) => {
        visit(item, [...steps, arrayMode === "wildcard" ? { kind: "wildcard" } : { kind: "index", index: idx }]);
      });
    } else if (steps.length > 0) {
      record(steps, v);
    }
  };

  visit(value, []);

  let rows: { path: string; type: string }[];
  if (arrayMode === "wildcard") {
    rows = orderedPaths.map((p) => ({ path: p, type: [...(seenTypes.get(p) ?? [])].join(" | ") }));
  } else {
    rows = entries;
  }

  if (sort) {
    rows.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  if (outputFormat === "json") {
    const list = rows.map((r) => r.path);
    return out(dump(list, indentOf(o)) + "\n", "paths.json", { paths: list.length }, undefined, warnings);
  }
  const text =
    rows.length === 0
      ? ""
      : (outputFormat === "withTypes" ? rows.map((r) => `${r.path}: ${r.type}`) : rows.map((r) => r.path)).join("\n") + "\n";
  return out(text, "paths.txt", { paths: rows.length }, undefined, warnings);
};

// ---------------------------------------------------------------------------------------------- 9. json-value-replacer
const valueReplacer: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const rawFind = o.raw.find === undefined || o.raw.find === null ? "" : String(o.raw.find);
  const rawReplace = o.raw.replace === undefined || o.raw.replace === null ? "" : String(o.raw.replace);
  if (rawFind.length > 200_000) throw E("INVALID_OPTION", "Find pattern is too long.");
  if (rawReplace.length > 200_000) throw E("INVALID_OPTION", "Replacement value is too long.");
  const matchMode = o.choice("matchMode", ["exact", "contains", "regex"] as const, "exact");
  const parseValues = o.bool("parseValues", false);
  const caseSensitive = o.bool("caseSensitive", true);
  const fields = new Set(parseKeyList(o.str("fields", "") ?? ""));
  const extraWarnings: string[] = [];

  if (matchMode !== "exact" && rawFind === "") {
    throw E("MISSING_OPTION", "Enter a value or pattern to find.");
  }

  let findVal: J = rawFind;
  let replaceVal: J = rawReplace;
  if (parseValues) {
    if (matchMode === "exact") {
      if (!rawFind.trim()) throw E("MISSING_OPTION", "Enter a valid JSON value to find.");
      const pf = parseJson(rawFind);
      findVal = plain(pf.value);
      extraWarnings.push(...pf.warnings);
    }
    if (!rawReplace.trim()) throw E("INVALID_OPTION", 'Enter a valid JSON replacement value such as 0, false, "" or null.');
    const pr = parseJson(rawReplace);
    replaceVal = plain(pr.value);
    extraWarnings.push(...pr.warnings);
  }

  let regex: RegExp | null = null;
  if (matchMode === "contains") {
    const escaped = rawFind.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    regex = new RegExp(escaped, caseSensitive ? "g" : "gi");
  } else if (matchMode === "regex") {
    try {
      regex = new RegExp(rawFind, caseSensitive ? "g" : "gi");
    } catch {
      throw E("INVALID_REGEX", "The search pattern is not a valid regular expression.");
    }
  }

  const canReplace = (key: string | null): boolean => fields.size === 0 || (key !== null && fields.has(key));
  let replacements = 0;

  const go = (v: J, key: string | null): J => {
    if (matchMode === "exact" && canReplace(key)) {
      if (parseValues) {
        if (safeDeepEqual(v, findVal)) {
          replacements++;
          return cloneJson(replaceVal);
        }
      } else if (typeof v === "string") {
        const eq = caseSensitive ? v === rawFind : v.toLowerCase() === rawFind.toLowerCase();
        if (eq) {
          replacements++;
          return rawReplace;
        }
      }
    }

    if (typeof v === "string" && regex && canReplace(key)) {
      regex.lastIndex = 0;
      if (matchMode === "contains") {
        const next = v.replace(regex, () => {
          replacements++;
          return typeof replaceVal === "string" ? replaceVal : dump(replaceVal, 0);
        });
        return next;
      }
      // regex mode supports capture groups ($1, etc.)
      let hit = false;
      const repStr = typeof replaceVal === "string" ? replaceVal : dump(replaceVal, 0);
      const next = v.replace(regex, (...args) => {
        hit = true;
        replacements++;
        const match = args[0] as string;
        const groups = args.slice(1, -2) as (string | undefined)[];
        return repStr.replace(/\$(\$|&|\d+)/g, (_, token: string) => {
          if (token === "$") return "$";
          if (token === "&") return match;
          const idx = Number(token) - 1;
          return idx >= 0 && idx < groups.length ? (groups[idx] ?? "") : `$${token}`;
        });
      });
      return hit ? next : v;
    }

    if (Array.isArray(v)) return v.map((item) => go(item, key));
    if (isObj(v)) {
      const res: JObj = {};
      for (const k of Object.keys(v)) setProp(res, k, go(v[k], k));
      return res;
    }
    return v;
  };

  const result = go(value, null);
  return out(dump(result, indentOf(o)) + "\n", "replaced.json", { replacements }, undefined, [...warnings, ...extraWarnings]);
};

// ---------------------------------------------------------------------------------------------- 10. json-field-mapper
interface MapRule {
  srcRaw: string;
  srcSteps: string[];
  dstSteps: string[];
}

function parseMapRules(raw: string): MapRule[] {
  const lines = raw
    .split(/[,\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    throw E("MISSING_OPTION", "Enter at least one mapping rule, such as oldKey -> newKey.");
  }
  const rules: MapRule[] = [];
  for (const line of lines) {
    const m = /^(.+?)\s*(?:->|=>|=|:)\s*(.+)$/.exec(line);
    if (!m) throw E("INVALID_MAP", `"${line}" is not in the form source -> target.`);
    const srcRaw = m[1].trim();
    const dstRaw = m[2].trim();
    const srcSteps = splitPath(srcRaw);
    const dstSteps = splitPath(dstRaw);
    if (!srcSteps.length || !dstSteps.length) {
      throw E("INVALID_MAP", `"${line}" is not in the form source -> target.`);
    }
    rules.push({ srcRaw, srcSteps, dstSteps });
  }
  return rules;
}

const fieldMapper: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as {"id": 1, "name": "Sok"}.');
  }
  const rules = parseMapRules(o.str("mapping", "") ?? "");
  const keepUnmapped = o.bool("keepUnmapped", false);
  const missing = o.choice("missing", ["skip", "null", "error"] as const, "skip");
  let mapped = 0;

  const mapObject = (obj: JObj): JObj => {
    const resolved: { rule: MapRule; found: boolean; val: J; usedLiteral: boolean }[] = rules.map((rule) => {
      if (hasOwn(obj, rule.srcRaw)) {
        return { rule, found: true, val: obj[rule.srcRaw], usedLiteral: true };
      }
      const hit = getByPath(obj, rule.srcSteps);
      return { rule, found: hit.found, val: hit.value, usedLiteral: false };
    });

    const res: JObj = keepUnmapped ? (cloneJson(obj) as JObj) : {};
    if (keepUnmapped) {
      for (const item of resolved) {
        if (!item.found) continue;
        if (item.usedLiteral) delete res[item.rule.srcRaw];
        else deleteByPath(res, item.rule.srcSteps, true);
      }
    }

    for (const item of resolved) {
      if (item.found) {
        setByPath(res, item.rule.dstSteps, cloneJson(item.val));
        mapped++;
      } else if (missing === "null") {
        setByPath(res, item.rule.dstSteps, null);
        mapped++;
      } else if (missing === "error") {
        throw E("KEY_NOT_FOUND", `The source path "${item.rule.srcRaw}" was not found.`);
      }
    }
    return res;
  };

  const result: J = Array.isArray(value)
    ? value.map((item) => (isObj(item) ? mapObject(item) : cloneJson(item)))
    : mapObject(value);

  return out(dump(result, indentOf(o)) + "\n", "mapped.json", { mapped }, undefined, warnings);
};

// ---------------------------------------------------------------------------------------------- 11. json-pivot
type PivotAgg = "last" | "first" | "sum" | "avg" | "min" | "max" | "count" | "list";

function aggregateValues(values: J[], agg: PivotAgg): J {
  if (agg === "count") return values.length;
  if (agg === "list") return values.map(cloneJson);
  if (agg === "first") return values.length ? cloneJson(values[0]) : null;
  if (agg === "last") return values.length ? cloneJson(values[values.length - 1]) : null;
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return null;
  if (agg === "sum") return nums.reduce((acc, n) => acc + n, 0);
  if (agg === "avg") return nums.reduce((acc, n) => acc + n, 0) / nums.length;
  if (agg === "min") return Math.min(...nums);
  return Math.max(...nums);
}

const pivot: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!Array.isArray(value)) {
    throw E("NEED_ARRAY", 'This tool requires an array of objects, such as [{"city":"Phnom Penh","quarter":"Q1","sales":1200}].');
  }
  const rowKeys = parseKeyList(o.str("rowKey", "") ?? "");
  const columnKey = (o.str("columnKey", "") ?? "").trim();
  const valueKey = (o.str("valueKey", "") ?? "").trim();
  const aggregate = o.choice("aggregate", ["last", "first", "sum", "avg", "min", "max", "count", "list"] as const, "sum");
  const fillMissing = o.choice("fillMissing", ["null", "zero", "omit"] as const, "null");
  const sortColumns = o.bool("sortColumns", false);

  if (!rowKeys.length) throw E("MISSING_OPTION", "Enter a row key field, such as city.");
  if (!columnKey) throw E("MISSING_OPTION", "Enter a column key field, such as quarter.");
  if (!valueKey && aggregate !== "count") throw E("MISSING_OPTION", "Enter a value field, such as sales.");

  for (const item of value) {
    if (!isObj(item)) throw E("NEED_OBJECT", "Every item in the array must be an object.");
  }

  if (value.length === 0) {
    return out("[]\n", "pivoted.json", { rows: 0, columns: 0 }, undefined, warnings);
  }

  const colOrder: string[] = [];
  const colSeen = new Set<string>();
  const rowKeySet = new Set(rowKeys);
  const extraWarnings: string[] = [];
  const warnedColOverlap = new Set<string>();

  interface Group {
    rowValues: J[];
    buckets: Map<string, J[]>;
  }
  const groups = new Map<string, Group>();

  for (const item of value as JObj[]) {
    const rowVals = rowKeys.map((rk) => (hasOwn(item, rk) ? item[rk] : null));
    const groupId = dump(rowVals, 0);
    let group = groups.get(groupId);
    if (!group) {
      group = { rowValues: rowVals, buckets: new Map() };
      groups.set(groupId, group);
    }

    const colVal = hasOwn(item, columnKey) ? item[columnKey] : null;
    const colName = toKeyString(colVal);
    if (rowKeySet.has(colName) && !warnedColOverlap.has(colName)) {
      warnedColOverlap.add(colName);
      extraWarnings.push(`Column value "${colName}" matches a row key name and overwrote it in the output.`);
    }
    if (!colSeen.has(colName)) {
      colSeen.add(colName);
      colOrder.push(colName);
    }

    const cellVal = valueKey && hasOwn(item, valueKey) ? item[valueKey] : null;
    let bucket = group.buckets.get(colName);
    if (!bucket) {
      bucket = [];
      group.buckets.set(colName, bucket);
    }
    bucket.push(cellVal);
  }

  const cols = sortColumns ? [...colOrder].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) : colOrder;
  const rows: JObj[] = [];

  for (const group of groups.values()) {
    const row: JObj = {};
    rowKeys.forEach((rk, i) => setProp(row, rk, cloneJson(group.rowValues[i])));
    for (const col of cols) {
      const bucket = group.buckets.get(col);
      if (bucket) {
        setProp(row, col, aggregateValues(bucket, aggregate));
      } else if (fillMissing === "null") {
        setProp(row, col, null);
      } else if (fillMissing === "zero") {
        setProp(row, col, 0);
      }
    }
    rows.push(row);
  }

  return out(dump(rows, indentOf(o)) + "\n", "pivoted.json", { rows: rows.length, columns: cols.length }, undefined, [
    ...warnings,
    ...extraWarnings,
  ]);
};

// ---------------------------------------------------------------------------------------------- 12. json-unpivot
const unpivot: Fn = (o) => {
  const { value, warnings } = readJson(o);
  if (!isObj(value) && !Array.isArray(value)) {
    throw E("NEED_OBJECT", 'This tool requires an object or an array of objects, such as [{"city":"Phnom Penh","Q1":1200,"Q2":1500}].');
  }
  const idKeys = parseKeyList(o.str("idKeys", "") ?? "");
  const valueKeys = parseKeyList(o.str("valueKeys", "") ?? "");
  const keyField = (o.str("keyField", "key") ?? "key").trim() || "key";
  const valueField = (o.str("valueField", "value") ?? "value").trim() || "value";
  const skipNulls = o.bool("skipNulls", false);

  if (keyField === valueField) {
    throw E("INVALID_OPTION", "The key column name and value column name must be different.");
  }

  const inputRows: JObj[] = Array.isArray(value) ? (value as JObj[]) : [value];
  for (const item of inputRows) {
    if (!isObj(item)) throw E("NEED_OBJECT", "Every item in the array must be an object.");
  }

  const idSet = new Set(idKeys);
  const valSet = valueKeys.length ? new Set(valueKeys) : null;
  const rows: JObj[] = [];

  for (const item of inputRows) {
    const keysToUnpivot = valSet
      ? valueKeys.filter((k) => hasOwn(item, k))
      : Object.keys(item).filter((k) => !idSet.has(k));

    for (const k of keysToUnpivot) {
      const cell = item[k];
      if (skipNulls && cell === null) continue;
      const outRow: JObj = {};
      for (const idKey of idKeys) {
        if (hasOwn(item, idKey)) setProp(outRow, idKey, cloneJson(item[idKey]));
      }
      setProp(outRow, keyField, k);
      setProp(outRow, valueField, cloneJson(cell));
      rows.push(outRow);
    }
  }

  return out(dump(rows, indentOf(o)) + "\n", "unpivoted.json", { rows: rows.length }, undefined, warnings);
};

export const OBJECT_TOOLS: Record<string, Fn> = {
  "json-object-pick": objectPick,
  "json-object-omit": objectOmit,
  "json-key-value-swap": keyValueSwap,
  "json-key-prefix": keyPrefix,
  "json-type-converter": typeConverter,
  "json-null-value-replacer": nullValueReplacer,
  "json-default-value-injector": defaultValueInjector,
  "json-key-path-extractor": keyPathExtractor,
  "json-value-replacer": valueReplacer,
  "json-field-mapper": fieldMapper,
  "json-pivot": pivot,
  "json-unpivot": unpivot,
};
