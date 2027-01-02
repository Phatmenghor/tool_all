import { hmac } from "@noble/hashes/hmac.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { runtimeT } from "@/i18n/runtime";
import type { Opts } from "../shared/opts";
import type { TextOut } from "../shared/report";
import { ADVANCED_TOOLS } from "./advanced";
import { E, type J, dump, isObj, out, parseJson, readText, typeOf, walk } from "./core";

type Engine = (o: Opts) => TextOut;
const report = (rows: unknown) => out(dump(rows), "results.json");

type Visitor = (o: Opts, v: J, path: string, key: string | null) => string | undefined;

function scan(visit: Visitor, privateMode = false): Engine {
  return (o) => {
    const input = readText(o, "input", "JSON");
    let parsed;
    try {
      parsed = parseJson(input);
    } catch (error) {
      if (!privateMode) throw error;
      throw E("INVALID_JSON", "Check the JSON syntax and input size.");
    }
    const { value, warnings } = parsed;
    const rows: unknown[] = [];
    const hidden = new Set<string>();
    if (privateMode) {
      // A secret can also occur as a property name earlier in the document.
      walk(value, (v, path, key) => {
        if (typeof v === "string" && visit(o, v, path, typeof key === "string" ? key : null)) hidden.add(v);
      });
    }
    const paths = new WeakMap<object, string>();
    let size = 0;
    walk(value, (v, path, key, parent) => {
      if (privateMode && parent && typeof parent === "object") {
        const base = paths.get(parent)!;
        if (typeof key === "number") path = base + "[" + key + "]";
        if (typeof key === "string") {
          const name = hidden.has(key) || secretPattern(key) || /^[a-zA-Z0-9_-]{24,}$/.test(key) ? "***" : key;
          path = base + (/^[A-Za-z_]\w*$/.test(name) ? "." + name : "[" + JSON.stringify(name) + "]");
        }
      }
      if (privateMode && v && typeof v === "object") paths.set(v, path);
      const kind = visit(o, v, path, typeof key === "string" ? key : null);
      if (!kind) return;
      if ((size += path.length + 64) > 10000000) throw E("TOO_LARGE", "Too many results. Scan a smaller sample.");
      if (privateMode) {
        const chars = typeof v === "string" ? Array.from(v.slice(0, 24)) : [];
        const preview = chars.slice(0, Math.min(3, Math.floor(chars.length / 4))).join("") + "***";
        rows.push({ path, kind, preview });
      } else rows.push({ path, kind });
    });
    return out(dump(rows), "results.json", {}, undefined, privateMode && warnings.length ? ["Repeated keys or large numbers detected."] : warnings);
  };
}

function secretPattern(v: string) {
  if (/Bearer\s+\S+|eyJ[\w-]+\.[\w-]+\.[\w-]+|gh[pousr]_[\w]{12,}/i.test(v)) return "token";
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[A-Z0-9]{16}|sk-[\w-]{16,}/.test(v)) return "key";
  if (/:\/\/[^\s/:@]+:[^\s/@]+@/.test(v)) return "credential";
}

const secrets = scan((o, v, _path, key) => {
  if (v === null || v === "") return;
  const name = key?.replace(/[^a-z0-9]/gi, "").toLowerCase() ?? "";
  if (/(password|passwd|pwd|passphrase)$/.test(name)) return "password";
  if (/(apikey|accesskey|privatekey|secretkey)(id)?$/.test(name)) return "key";
  if (/(token|authorization|bearer)$/.test(name)) return "token";
  if (/(credentials?|secret|connectionstring)$/.test(name)) return "credential";
  if (o.bool("patterns", true) && typeof v === "string") return secretPattern(v);
}, true);

const pii = scan((o, v) => {
  if (typeof v !== "string") return;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(v.trim())) return "email";
  if (/^\d{3}-\d{2}-\d{4}$/.test(v)) return "SSN";
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v) && v.split(".").every(x => Number(x) <= 255)) return "IPv4";
  if (o.bool("phones", true) && /^\+?[\d ().-]+$/.test(v) && /^\d{8,15}$/.test(v.replace(/\D/g, ""))) return "phone";
});

function frequency(fields: boolean): Engine {
  return o => {
    const { value, warnings } = parseJson(readText(o, "input", "JSON"));
    const counts = new Map<J, number>();
    walk(value, (v, _path, key) => {
      if (fields ? typeof key !== "string" : isObj(v) || Array.isArray(v)) return;
      let item = fields ? key : v;
      if (typeof item === "string" && o.bool("ignoreCase", false)) item = item.toLowerCase();
      if (typeof item === "number" && Number.isInteger(item) && !Number.isSafeInteger(item))
        throw E("INVALID_JSON", "Quote large integers before counting values.");
      counts.set(item, (counts.get(item) ?? 0) + 1);
    });
    const rows = [...counts].sort((a,b) => b[1]-a[1]).map(([item,count]) => ({ [fields ? "field" : "value"]: item, count }));
    return out(dump(rows), "frequency.json", {}, undefined, warnings);
  };
}

function digest(keyed: boolean): Engine {
  return o => {
    let text = readText(o, "input", "JSON");
    const { warnings, value } = parseJson(text);
    if (o.bool("canonical", false)) {
      walk(value, v => {
        if (typeof v === "number" && Number.isInteger(v) && !Number.isSafeInteger(v))
          throw E("INVALID_JSON", "Quote large integers before canonicalizing.");
      });
      if (warnings.length) throw E("INVALID_JSON", "Remove duplicate keys before canonicalizing.");
      const result = ADVANCED_TOOLS["json-canonicalizer"](o);
      if (!("text" in result)) throw E("INVALID_JSON", "Cannot canonicalize JSON.");
      text = result.text;
    }
    const hash = { sha256, sha384, sha512 }[o.choice("algorithm", ["sha256","sha384","sha512"] as const, "sha256")];
    const bytes = new TextEncoder();
    const data = bytes.encode(text);
    const mac = keyed ? hmac(hash, bytes.encode(o.str("key", null, true)!), data) : hash(data);
    return out(bytesToHex(mac), keyed ? "hmac.txt" : "hash.txt");
  };
}

export const SCAN_TOOLS: Record<string, (o: Opts) => TextOut> = {
  "json-secret-detector": secrets,
  "json-pii-detector": pii,
  "json-duplicate-key-detector": o => {
    const { warnings } = parseJson(readText(o, "input", "JSON"));
    const prefix = runtimeT("engineErrors.json.theKeyAppearsMoreThan", { k: "\0", line: 1 }).split("\0")[0];
    const duplicates = warnings.filter(w => w.startsWith(prefix));
    return report(o.bool("countOnly", false) ? duplicates.length : duplicates);
  },
  "json-prototype-pollution-detector": scan((o, _v, _path, k) => {
    if (k === "__proto__" || (o.bool("extended", true) && (k === "constructor" || k === "prototype"))) return k;
  }),
  "json-type-detector": scan((o,v,path) => path === "$" || o.bool("nested", true) ? typeOf(v) : undefined),
  "json-field-frequency": frequency(true),
  "json-value-frequency": frequency(false),
  "json-null-field-analyzer": scan((o,v) => {
    if (v === null) return "null";
    if (v === "" && o.bool("strings", true)) return "empty string";
    if (Array.isArray(v) && !v.length && o.bool("arrays", true)) return "empty array";
    if (isObj(v) && !Object.keys(v).length && o.bool("objects", true)) return "empty object";
  }),
  "json-sha256-hash": digest(false),
  "json-hmac-generator": digest(true),
};
