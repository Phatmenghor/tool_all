/* JSON Tools: small real implementations of the formats that need no library (XML, BSON, MessagePack, tables, env, properties ...). */
import { E, J, JObj, isObj, dump } from "./core";

const unsafe = (k: string) => k === "__proto__" || k === "constructor" || k === "prototype";
export const setKey = (o: JObj, k: string, v: J) => {
  if (unsafe(k)) throw E("UNSAFE_KEY", `The key "${k}" is not allowed because it could change how objects behave.`);
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

// ------------------------------------------------------------------------------------------------ cells / tables
/** Stops spreadsheet programs from running a cell that starts with = + - @ as a formula. */
const safeCell = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s) ? `'${s}` : s);
export const cellText = (v: J | undefined, guard: boolean): string => {
  if (v === undefined || v === null) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return guard ? safeCell(s) : s;
};

/** An array of objects (or one object) as columns and rows; nested objects get "a.b" columns, other nested values stay as JSON. */
export function toTable(v: J): { columns: string[]; rows: Record<string, J>[] } {
  const items: J[] = Array.isArray(v) ? v : [v];
  if (!items.length) throw E("EMPTY_ARRAY", "The array is empty, so there is nothing to put in a table.");
  const columns: string[] = [];
  const seen = new Set<string>();
  const rows = items.map((it) => {
    const r: Record<string, J> = {};
    const put = (k: string, x: J) => {
      r[k] = x;
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
    };
    if (isObj(it)) {
      const go = (x: JObj, p: string) => {
        for (const k of Object.keys(x)) {
          const val = x[k];
          if (isObj(val) && Object.keys(val).length) go(val, p + k + ".");
          else put(p + k, val);
        }
      };
      go(it, "");
    } else put("value", it);
    return r;
  });
  return { columns, rows };
}

export function csvLine(cells: string[], delim: string): string {
  return cells.map((c) => (c.includes(delim) || /["\r\n]/.test(c) || /^\s|\s$/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(delim);
}
export function readDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    q = false,
    any = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === "") {
      q = true;
      any = true;
    } else if (c === delim) {
      row.push(cell);
      cell = "";
      any = true;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      if (any || row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
      any = false;
    } else {
      cell += c;
      any = true;
    }
  }
  if (q) throw E("INVALID_CSV", "A quoted value is not closed, so the table cannot be read.");
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
/** "true" "12" "null" become real values when `auto` is on. */
export const guess = (s: string, auto: boolean): J => {
  if (!auto) return s;
  const t = s.trim();
  if (t === "") return "";
  if (t === "true") return true;
  if (t === "false") return false;
  if (t === "null") return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isSafeInteger(n) || !/^-?\d+$/.test(t)) return n;
  }
  return s;
};
export function rowsToObjects(rows: string[][], header: boolean, auto: boolean, unflat: boolean): J[] {
  if (!rows.length) throw E("EMPTY", "There are no rows to convert.");
  const head = header ? rows[0].map((h, i) => (h.trim() ? h.trim() : `column${i + 1}`)) : rows[0].map((_, i) => `column${i + 1}`);
  const body = header ? rows.slice(1) : rows;
  return body.map((r) => {
    const o: JObj = {};
    head.forEach((h, i) => {
      const v = guess(r[i] ?? "", auto);
      if (unflat && h.includes(".")) {
        const steps = h.split(".");
        let cur = o;
        steps.forEach((s, k) => {
          if (k === steps.length - 1) setKey(cur, s, v);
          else {
            if (!isObj(cur[s])) setKey(cur, s, {});
            cur = cur[s] as JObj;
          }
        });
      } else setKey(o, h, v);
    });
    return o;
  });
}

// ------------------------------------------------------------------------------------------------ XML
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const xmlName = (k: string) => {
  let n = k.replace(/[^\p{L}\p{N}_.-]/gu, "_");
  if (!/^[\p{L}_]/u.test(n)) n = "_" + n;
  if (/^xml/i.test(n)) n = "_" + n;
  return n;
};

export function toXml(value: J, root: string, indent: string, decl: boolean): string {
  const lines: string[] = [];
  const nl = indent ? "\n" : "";
  const emit = (name: string, v: J, pad: string) => {
    const tag = xmlName(name);
    if (Array.isArray(v)) {
      for (const x of v) emit(name, x, pad);
      return;
    }
    if (isObj(v)) {
      const attrs = Object.keys(v)
        .filter((k) => k.startsWith("@"))
        .map((k) => ` ${xmlName(k.slice(1))}="${xmlEsc(String(v[k]))}"`)
        .join("");
      const kids = Object.keys(v).filter((k) => !k.startsWith("@") && k !== "#text");
      const text = v["#text"];
      if (!kids.length && text === undefined) {
        lines.push(`${pad}<${tag}${attrs}/>`);
        return;
      }
      if (!kids.length) {
        lines.push(`${pad}<${tag}${attrs}>${xmlEsc(String(text))}</${tag}>`);
        return;
      }
      lines.push(`${pad}<${tag}${attrs}>`);
      if (text !== undefined) lines.push(`${pad}${indent}${xmlEsc(String(text))}`);
      for (const k of kids) emit(k, v[k], pad + indent);
      lines.push(`${pad}</${tag}>`);
      return;
    }
    lines.push(v === null ? `${pad}<${tag}/>` : `${pad}<${tag}>${xmlEsc(String(v))}</${tag}>`);
  };
  if (isObj(value) && Object.keys(value).length === 1 && !Object.keys(value)[0].startsWith("@") && root === "")
    emit(Object.keys(value)[0], value[Object.keys(value)[0]], "");
  else emit(root || "root", Array.isArray(value) ? { item: value } : value, "");
  return (decl ? `<?xml version="1.0" encoding="UTF-8"?>${nl}` : "") + lines.join(nl);
}

const ENT: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const decodeEnt = (s: string) =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, g: string) => {
    if (g[0] === "#") {
      const n = g[1] === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      try {
        return String.fromCodePoint(n);
      } catch {
        return m;
      }
    }
    return ENT[g] ?? m;
  });

/** Reads XML without resolving DOCTYPE or external entities. Attributes become "@name", mixed text becomes "#text". */
export function fromXml(src: string, opts: { attributes: boolean; auto: boolean }): J {
  let i = 0;
  const bad = (m: string): never => {
    const before = src.slice(0, i);
    const line = before.split("\n").length;
    throw E("INVALID_XML", `Invalid XML near line ${line}: ${m}`);
  };
  const skip = () => {
    for (;;) {
      if (src.startsWith("<?", i)) {
        const e = src.indexOf("?>", i);
        if (e < 0) bad("an XML declaration is not closed");
        i = e + 2;
      } else if (src.startsWith("<!--", i)) {
        const e = src.indexOf("-->", i);
        if (e < 0) bad("a comment is not closed");
        i = e + 3;
      } else if (src.startsWith("<!DOCTYPE", i) || src.startsWith("<!doctype", i)) {
        let d = 0;
        for (; i < src.length; i++) {
          if (src[i] === "[") d++;
          else if (src[i] === "]") d--;
          else if (src[i] === ">" && d <= 0) {
            i++;
            break;
          }
        }
      } else if (/\s/.test(src[i] ?? "x")) i++;
      else break;
    }
  };
  const el = (depth: number): [string, J] => {
    if (depth > 200) bad("the XML is nested too deeply");
    if (src[i] !== "<") bad("expected a tag");
    i++;
    const nm = /^[^\s/>]+/.exec(src.slice(i, i + 300));
    if (!nm) return bad("the tag has no name");
    const name = nm[0];
    i += name.length;
    const attrs: JObj = {};
    for (;;) {
      while (/\s/.test(src[i] ?? "")) i++;
      if (src[i] === "/" && src[i + 1] === ">") {
        i += 2;
        return [name, finish(attrs, [], "", true)];
      }
      if (src[i] === ">") {
        i++;
        break;
      }
      const am = /^([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/.exec(src.slice(i, i + 5000));
      if (!am) return bad(`the tag <${name}> has an attribute that is not written as name="value"`);
      if (opts.attributes) setKey(attrs, "@" + am[1], decodeEnt(am[3] ?? am[4] ?? ""));
      i += am[0].length;
    }
    const kids: [string, J][] = [];
    let text = "";
    for (;;) {
      if (i >= src.length) bad(`the tag <${name}> is not closed`);
      if (src.startsWith("</", i)) {
        const e = src.indexOf(">", i);
        if (src.slice(i + 2, e).trim() !== name) bad(`</${src.slice(i + 2, e).trim()}> does not match <${name}>`);
        i = e + 1;
        return [name, finish(attrs, kids, text, false)];
      }
      if (src.startsWith("<!--", i)) {
        const e = src.indexOf("-->", i);
        if (e < 0) bad("a comment is not closed");
        i = e + 3;
        continue;
      }
      if (src.startsWith("<![CDATA[", i)) {
        const e = src.indexOf("]]>", i);
        if (e < 0) bad("a CDATA block is not closed");
        text += src.slice(i + 9, e);
        i = e + 3;
        continue;
      }
      if (src.startsWith("<?", i)) {
        const e = src.indexOf("?>", i);
        i = e < 0 ? src.length : e + 2;
        continue;
      }
      if (src[i] === "<") {
        kids.push(el(depth + 1));
        continue;
      }
      const next = src.indexOf("<", i);
      text += decodeEnt(next < 0 ? src.slice(i) : src.slice(i, next));
      i = next < 0 ? src.length : next;
    }
  };
  const finish = (attrs: JObj, kids: [string, J][], text: string, empty: boolean): J => {
    const t = text.trim();
    const hasAttrs = Object.keys(attrs).length > 0;
    if (!kids.length && !hasAttrs) return empty || t === "" ? null : opts.auto ? guess(t, true) : t;
    const o: JObj = { ...attrs };
    const many = new Set<J[]>();
    for (const [k, v] of kids) {
      if (k in o) {
        const cur = o[k];
        if (Array.isArray(cur) && many.has(cur)) cur.push(v);
        else {
          const arr: J[] = [cur, v];
          many.add(arr);
          setKey(o, k, arr);
        }
      } else setKey(o, k, v);
    }
    if (t) setKey(o, "#text", opts.auto ? guess(t, true) : t);
    return o;
  };
  skip();
  const [rootName, rootVal] = el(0);
  skip();
  if (i < src.length) bad("there is extra content after the root element");
  return { [rootName]: rootVal };
}

// ------------------------------------------------------------------------------------------------ BSON
export function toBson(v: J): Uint8Array {
  if (!isObj(v)) throw E("NEED_OBJECT", "BSON stores documents, so the JSON must be an object. Wrap other values in an object first.");
  const enc = new TextEncoder();
  const parts: number[] = [];
  const doc = (obj: JObj | J[]): Uint8Array => {
    const body: number[] = [];
    const entries: [string, J][] = Array.isArray(obj) ? obj.map((x, i) => [String(i), x]) : Object.keys(obj).map((k) => [k, obj[k]]);
    for (const [k, x] of entries) {
      const kb = enc.encode(k);
      if (kb.includes(0)) throw E("INVALID_KEY", "A BSON key cannot contain a null character.");
      let type: number;
      let data: number[] = [];
      const dv = new DataView(new ArrayBuffer(8));
      if (x === null) type = 0x0a;
      else if (typeof x === "boolean") {
        type = 0x08;
        data = [x ? 1 : 0];
      } else if (typeof x === "number") {
        if (Number.isInteger(x) && Math.abs(x) <= 0x7fffffff) {
          type = 0x10;
          dv.setInt32(0, x, true);
          data = [...new Uint8Array(dv.buffer, 0, 4)];
        } else if (Number.isSafeInteger(x)) {
          type = 0x12;
          dv.setBigInt64(0, BigInt(x), true);
          data = [...new Uint8Array(dv.buffer)];
        } else {
          type = 0x01;
          dv.setFloat64(0, x, true);
          data = [...new Uint8Array(dv.buffer)];
        }
      } else if (typeof x === "string") {
        const sb = enc.encode(x);
        const l = new DataView(new ArrayBuffer(4));
        l.setInt32(0, sb.length + 1, true);
        type = 0x02;
        data = [...new Uint8Array(l.buffer), ...sb, 0];
      } else {
        type = Array.isArray(x) ? 0x04 : 0x03;
        data = [...doc(x)];
      }
      body.push(type, ...kb, 0, ...data);
    }
    const total = new DataView(new ArrayBuffer(4));
    total.setInt32(0, body.length + 5, true);
    return new Uint8Array([...new Uint8Array(total.buffer), ...body, 0]);
  };
  void parts;
  return doc(v);
}
export function fromBson(buf: Uint8Array): J {
  const dec = new TextDecoder("utf-8", { fatal: true });
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const bad = (): never => {
    throw E("INVALID_BSON", "This is not a valid BSON document (it ends too early or has an unknown type).");
  };
  const doc = (start: number, isArr: boolean, depth: number): [J, number] => {
    if (depth > 100 || start + 5 > buf.length) bad();
    const size = dv.getInt32(start, true);
    const end = start + size;
    if (size < 5 || end > buf.length || buf[end - 1] !== 0) bad();
    let p = start + 4;
    const o: JObj = {};
    const arr: J[] = [];
    while (p < end - 1) {
      const type = buf[p++];
      let z = p;
      while (z < end && buf[z] !== 0) z++;
      const key = dec.decode(buf.subarray(p, z));
      p = z + 1;
      let v: J;
      switch (type) {
        case 0x01:
          v = dv.getFloat64(p, true);
          p += 8;
          break;
        case 0x02: {
          const l = dv.getInt32(p, true);
          if (l < 1) bad();
          v = dec.decode(buf.subarray(p + 4, p + 4 + l - 1));
          p += 4 + l;
          break;
        }
        case 0x03:
        case 0x04: {
          const r = doc(p, type === 0x04, depth + 1);
          v = r[0];
          p = r[1];
          break;
        }
        case 0x05: {
          const l = dv.getInt32(p, true);
          v = { $binary: btoa(String.fromCharCode(...buf.subarray(p + 5, p + 5 + l))), $type: buf[p + 4] };
          p += 5 + l;
          break;
        }
        case 0x07:
          v = { $oid: [...buf.subarray(p, p + 12)].map((b) => b.toString(16).padStart(2, "0")).join("") };
          p += 12;
          break;
        case 0x08:
          v = buf[p++] === 1;
          break;
        case 0x09: {
          const ms = Number(dv.getBigInt64(p, true));
          v = { $date: new Date(ms).toISOString() };
          p += 8;
          break;
        }
        case 0x0a:
          v = null;
          break;
        case 0x10:
          v = dv.getInt32(p, true);
          p += 4;
          break;
        case 0x12: {
          const b = dv.getBigInt64(p, true);
          v = Number(b);
          p += 8;
          break;
        }
        default:
          throw E("UNSUPPORTED_BSON", `This BSON document uses a value type (0x${type.toString(16)}) that this tool does not read.`);
      }
      if (isArr) arr.push(v);
      else setKey(o, key, v);
    }
    return [isArr ? arr : o, end];
  };
  return doc(0, false, 0)[0];
}

// ------------------------------------------------------------------------------------------------ MessagePack
export function toMsgpack(v: J): Uint8Array {
  const enc = new TextEncoder();
  const out: number[] = [];
  const u = (n: number, bytes: number) => {
    for (let b = bytes - 1; b >= 0; b--) out.push(Math.floor(n / 2 ** (8 * b)) & 0xff);
  };
  const go = (x: J, depth: number) => {
    if (depth > 200) throw E("TOO_DEEP", "The data is nested too deeply.");
    if (x === null) out.push(0xc0);
    else if (typeof x === "boolean") out.push(x ? 0xc3 : 0xc2);
    else if (typeof x === "number") {
      if (Number.isInteger(x) && Number.isSafeInteger(x)) {
        if (x >= 0) {
          if (x < 128) out.push(x);
          else if (x < 256) {
            out.push(0xcc);
            u(x, 1);
          } else if (x < 65536) {
            out.push(0xcd);
            u(x, 2);
          } else if (x < 2 ** 32) {
            out.push(0xce);
            u(x, 4);
          } else {
            out.push(0xcf);
            u(x, 8);
          }
        } else if (x >= -32) out.push(0x100 + x);
        else if (x >= -128) {
          out.push(0xd0);
          out.push(x & 0xff);
        } else if (x >= -32768) {
          out.push(0xd1);
          u(x + 65536, 2);
        } else if (x >= -(2 ** 31)) {
          out.push(0xd2);
          u(x + 2 ** 32, 4);
        } else {
          out.push(0xd3);
          const b = new DataView(new ArrayBuffer(8));
          b.setBigInt64(0, BigInt(x));
          out.push(...new Uint8Array(b.buffer));
        }
      } else {
        out.push(0xcb);
        const b = new DataView(new ArrayBuffer(8));
        b.setFloat64(0, x);
        out.push(...new Uint8Array(b.buffer));
      }
    } else if (typeof x === "string") {
      const b = enc.encode(x);
      if (b.length < 32) out.push(0xa0 | b.length);
      else if (b.length < 256) {
        out.push(0xd9);
        u(b.length, 1);
      } else if (b.length < 65536) {
        out.push(0xda);
        u(b.length, 2);
      } else {
        out.push(0xdb);
        u(b.length, 4);
      }
      for (const c of b) out.push(c);
    } else if (Array.isArray(x)) {
      if (x.length < 16) out.push(0x90 | x.length);
      else if (x.length < 65536) {
        out.push(0xdc);
        u(x.length, 2);
      } else {
        out.push(0xdd);
        u(x.length, 4);
      }
      for (const c of x) go(c, depth + 1);
    } else {
      const ks = Object.keys(x);
      if (ks.length < 16) out.push(0x80 | ks.length);
      else if (ks.length < 65536) {
        out.push(0xde);
        u(ks.length, 2);
      } else {
        out.push(0xdf);
        u(ks.length, 4);
      }
      for (const k of ks) {
        go(k, depth + 1);
        go(x[k], depth + 1);
      }
    }
  };
  go(v, 0);
  return Uint8Array.from(out);
}
export function fromMsgpack(buf: Uint8Array): J {
  const dec = new TextDecoder("utf-8", { fatal: true });
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 0;
  const need = (n: number) => {
    if (p + n > buf.length) throw E("INVALID_MSGPACK", "This is not valid MessagePack (the data ends too early).");
  };
  const str = (n: number): string => {
    need(n);
    const s = dec.decode(buf.subarray(p, p + n));
    p += n;
    return s;
  };
  const arr = (n: number, d: number): J[] => {
    const a: J[] = [];
    for (let k = 0; k < n; k++) a.push(go(d + 1));
    return a;
  };
  const map = (n: number, d: number): J => {
    const o: JObj = {};
    for (let k = 0; k < n; k++) {
      const key = go(d + 1);
      setKey(o, String(key), go(d + 1));
    }
    return o;
  };
  const go = (d: number): J => {
    if (d > 200) throw E("TOO_DEEP", "The data is nested too deeply.");
    need(1);
    const t = buf[p++];
    if (t < 0x80) return t;
    if (t >= 0xe0) return t - 0x100;
    if (t >= 0xa0 && t <= 0xbf) return str(t & 0x1f);
    if (t >= 0x90 && t <= 0x9f) return arr(t & 0x0f, d);
    if (t >= 0x80 && t <= 0x8f) return map(t & 0x0f, d);
    switch (t) {
      case 0xc0:
        return null;
      case 0xc2:
        return false;
      case 0xc3:
        return true;
      case 0xca: {
        need(4);
        const v = dv.getFloat32(p);
        p += 4;
        return v;
      }
      case 0xcb: {
        need(8);
        const v = dv.getFloat64(p);
        p += 8;
        return v;
      }
      case 0xcc: {
        need(1);
        return buf[p++];
      }
      case 0xcd: {
        need(2);
        const v = dv.getUint16(p);
        p += 2;
        return v;
      }
      case 0xce: {
        need(4);
        const v = dv.getUint32(p);
        p += 4;
        return v;
      }
      case 0xcf: {
        need(8);
        const v = Number(dv.getBigUint64(p));
        p += 8;
        return v;
      }
      case 0xd0: {
        need(1);
        return dv.getInt8(p++);
      }
      case 0xd1: {
        need(2);
        const v = dv.getInt16(p);
        p += 2;
        return v;
      }
      case 0xd2: {
        need(4);
        const v = dv.getInt32(p);
        p += 4;
        return v;
      }
      case 0xd3: {
        need(8);
        const v = Number(dv.getBigInt64(p));
        p += 8;
        return v;
      }
      case 0xd9: {
        need(1);
        return str(buf[p++]);
      }
      case 0xda: {
        need(2);
        const n = dv.getUint16(p);
        p += 2;
        return str(n);
      }
      case 0xdb: {
        need(4);
        const n = dv.getUint32(p);
        p += 4;
        return str(n);
      }
      case 0xdc: {
        need(2);
        const n = dv.getUint16(p);
        p += 2;
        return arr(n, d);
      }
      case 0xdd: {
        need(4);
        const n = dv.getUint32(p);
        p += 4;
        return arr(n, d);
      }
      case 0xde: {
        need(2);
        const n = dv.getUint16(p);
        p += 2;
        return map(n, d);
      }
      case 0xdf: {
        need(4);
        const n = dv.getUint32(p);
        p += 4;
        return map(n, d);
      }
      case 0xc4:
      case 0xc5:
      case 0xc6: {
        const w = t === 0xc4 ? 1 : t === 0xc5 ? 2 : 4;
        need(w);
        const n = w === 1 ? buf[p] : w === 2 ? dv.getUint16(p) : dv.getUint32(p);
        p += w;
        need(n);
        const b = buf.subarray(p, p + n);
        p += n;
        return { $binary: btoa(String.fromCharCode(...b)) };
      }
      default:
        throw E("UNSUPPORTED_MSGPACK", `This MessagePack data uses a type (0x${t.toString(16)}) that this tool does not read.`);
    }
  };
  const v = go(0);
  if (p < buf.length) throw E("INVALID_MSGPACK", "There is extra data after the first MessagePack value.");
  return v;
}

// ------------------------------------------------------------------------------------------------ text encodings
export const b64encode = (s: string, urlSafe: boolean) => {
  const u = new TextEncoder().encode(s);
  let bin = "";
  // in blocks: spreading a large array into one call overflows the stack
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000));
  const b = btoa(bin);
  return urlSafe ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
};
export function b64bytes(text: string): Uint8Array {
  const t = text
    .replace(/^data:[^,]*,/, "")
    .replace(/\s+/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t)) throw E("INVALID_BASE64", "This is not valid Base64 text.");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export function binaryInput(text: string): Uint8Array {
  const t = text.trim();
  const compact = t.replace(/\s+/g, "");
  const hex = compact.replace(/^0x/i, "");
  if (/^(?:[0-9a-fA-F]{2})+$/.test(hex))
    return Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
  return b64bytes(t);
}
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

// ------------------------------------------------------------------------------------------------ query strings, env, properties
export function toQuery(v: J, style: "brackets" | "dots" | "repeat"): string {
  const pairs: string[] = [];
  const enc = (s: string) => encodeURIComponent(s);
  const go = (x: J, key: string) => {
    if (Array.isArray(x))
      x.forEach((c, i) =>
        go(
          c,
          style === "repeat"
            ? key
            : style === "dots"
              ? `${key}.${i}`
              : `${key}[${style === "brackets" && c !== null && typeof c !== "object" ? "" : i}]`,
        ),
      );
    else if (isObj(x)) for (const k of Object.keys(x)) go(x[k], key ? (style === "dots" ? `${key}.${k}` : `${key}[${k}]`) : k);
    else pairs.push(`${enc(key)}=${x === null ? "" : enc(String(x))}`);
  };
  if (!isObj(v)) throw E("NEED_OBJECT", 'This tool requires an object, such as {"page": 1}.');
  go(v, "");
  return pairs.join("&");
}
export function fromQuery(q: string, auto: boolean): J {
  const s = q
    .trim()
    .replace(/^[^?]*\?/, "")
    .replace(/#.*$/, "");
  const root: JObj = {};
  for (const part of s.split("&").filter(Boolean)) {
    const eq = part.indexOf("=");
    let k: string, val: string;
    try {
      k = decodeURIComponent((eq < 0 ? part : part.slice(0, eq)).replace(/\+/g, " "));
      val = eq < 0 ? "" : decodeURIComponent(part.slice(eq + 1).replace(/\+/g, " "));
    } catch {
      throw E("INVALID_QUERY", `"${part.slice(0, 40)}" is not correctly percent-encoded.`);
    }
    const steps = k
      .replace(/\]/g, "")
      .split(/\[|\./)
      .filter((x, i) => i === 0 || x !== "" || true);
    let cur: JObj | J[] = root;
    steps.forEach((st, idx) => {
      const last = idx === steps.length - 1;
      const nextArr = !last && (steps[idx + 1] === "" || /^\d+$/.test(steps[idx + 1]));
      const slot = Array.isArray(cur) ? (st === "" ? cur.length : Number(st)) : st;
      if (last) {
        const g = guess(val, auto);
        if (!Array.isArray(cur) && slot in cur && !Array.isArray(cur[slot as string])) {
          const prev = cur[slot as string];
          setKey(cur as JObj, slot as string, [prev, g]);
        } else if (!Array.isArray(cur) && Array.isArray(cur[slot as string])) (cur[slot as string] as J[]).push(g);
        else if (Array.isArray(cur)) cur[slot as number] = g;
        else setKey(cur, slot as string, g);
        return;
      }
      const holder = cur as JObj;
      if (!Array.isArray(cur)) {
        if (typeof holder[slot as string] !== "object" || holder[slot as string] === null)
          setKey(holder, slot as string, nextArr ? [] : {});
        cur = holder[slot as string] as JObj | J[];
      } else {
        if (typeof cur[slot as number] !== "object" || cur[slot as number] === null) cur[slot as number] = nextArr ? [] : {};
        cur = cur[slot as number] as JObj | J[];
      }
    });
  }
  return root;
}

export const propEsc = (s: string, key: boolean) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\f/g, "\\f")
    .replace(key ? /([=:\s#!])/g : /^(\s)/, "\\$1");
export function fromProperties(text: string): [string, string][] {
  const logical: string[] = [];
  let cur = "";
  let continued = false;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = continued ? raw.replace(/^[ \t\f]+/, "") : raw;
    let slashes = 0;
    while (line[line.length - slashes - 1] === "\\") slashes++;
    if (slashes % 2 === 1) {
      cur += line.slice(0, -1);
      continued = true;
      continue;
    }
    logical.push(cur + line);
    cur = "";
    continued = false;
  }
  if (cur) logical.push(cur);
  const escapes: Record<string, string> = { n: "\n", r: "\r", t: "\t", f: "\f" };
  const un = (s: string) =>
    s.replace(/\\(?:u([0-9a-fA-F]{4})|([\s\S]))/g, (_, hex: string | undefined, character: string | undefined) => {
      if (hex) return String.fromCharCode(parseInt(hex, 16));
      if (character === "u") throw E("INVALID_PROPERTIES", "A properties Unicode escape requires exactly four hexadecimal digits.");
      return escapes[character!] ?? character!;
    });
  const res: [string, string][] = [];
  for (const l0 of logical) {
    const l = l0.replace(/^\s+/, "");
    if (!l || l[0] === "#" || l[0] === "!") continue;
    let i = 0;
    while (i < l.length && !/[=:\s]/.test(l[i])) i += l[i] === "\\" ? 2 : 1;
    const key = l.slice(0, i);
    const rest = l.slice(i).replace(/^\s*[=:]?\s*/, "");
    res.push([un(key), un(rest)]);
  }
  return res;
}

export const shellQuote = (s: string) =>
  /^[A-Za-z0-9_@%+=:,./-]*$/.test(s) ? s : `"${s.replace(/(["\\$`])/g, "\\$1").replace(/\n/g, "\\n")}"`;
export function fromEnv(text: string): [string, string][] {
  const res: [string, string][] = [];
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((raw, idx) => {
      const l = raw.trim();
      if (!l || l.startsWith("#")) return;
      const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(l);
      if (!m) throw E("INVALID_ENV", `Line ${idx + 1} is not in the form NAME=value.`);
      let v = m[2];
      if (v.startsWith('"')) {
        const e = /^"((?:[^"\\]|\\.)*)"/.exec(v);
        v = e
          ? e[1]
              .replace(/\\(["\\$`])/g, "$1")
              .replace(/\\n/g, "\n")
              .replace(/\\t/g, "\t")
          : v.slice(1);
      } else if (v.startsWith("'")) {
        const e = /^'([^']*)'/.exec(v);
        v = e ? e[1] : v.slice(1);
      } else v = v.replace(/\s+#.*$/, "").trim();
      res.push([m[1], v]);
    });
  return res;
}

export function unflattenPairs(pairs: [string, J][], sep: string, arrays: boolean): J {
  const root: JObj = {};
  for (const [key, val] of pairs) {
    const steps = sep ? key.split(sep) : [key];
    let cur: JObj | J[] = root;
    steps.forEach((s, idx) => {
      const last = idx === steps.length - 1;
      const nextIdx = arrays && !last && /^\d+$/.test(steps[idx + 1]);
      const holder = cur as JObj;
      const slot = Array.isArray(cur) ? Number(s) : s;
      if (last) {
        if (Array.isArray(cur)) cur[slot as number] = val;
        else setKey(holder, slot as string, val);
        return;
      }
      const existing = Array.isArray(cur) ? cur[slot as number] : holder[slot as string];
      const next = existing !== null && typeof existing === "object" ? existing : nextIdx ? [] : {};
      if (Array.isArray(cur)) cur[slot as number] = next;
      else setKey(holder, slot as string, next);
      cur = next as JObj | J[];
    });
  }
  return root;
}

// ------------------------------------------------------------------------------------------------ markdown / html tables
export const mdEsc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
export function readMdTable(text: string): string[][] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.includes("|"));
  if (lines.length < 2) throw E("INVALID_TABLE", "Paste a Markdown table with a header row and a line such as | --- | --- |.");
  const split = (l: string) =>
    l
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split(/(?<!\\)\|/)
      .map((c) =>
        c
          .trim()
          .replace(/\\\|/g, "|")
          .replace(/<br\s*\/?>/gi, "\n"),
      );
  const rows = lines.map(split);
  if (!rows[1].every((c) => /^:?-{1,}:?$/.test(c)))
    throw E("INVALID_TABLE", "The second line must be the separator, such as | --- | --- |.");
  return [rows[0], ...rows.slice(2)];
}
export { dump };
