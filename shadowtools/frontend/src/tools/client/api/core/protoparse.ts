/* A small .proto (proto2/proto3) parser that keeps comments and line/column positions, which protobufjs does not. It powers the editor, viewer,
 * formatter, validator, comparison and breaking-change tools. Encoding and decoding use protobufjs (core/protojs.ts), not this file. */

export interface Comments {
  lead: string[];
  trail?: string;
}
export interface Pos {
  line: number;
  col: number;
}
export interface Field extends Pos {
  label?: "optional" | "repeated" | "required";
  type: string;
  name: string;
  number: number;
  options: string[];
  map?: { key: string; value: string };
  oneof?: string;
  comments: Comments;
}
export interface EnumValue extends Pos {
  name: string;
  number: number;
  options: string[];
  comments: Comments;
}
export interface Reserved extends Pos {
  ranges: [number, number][];
  names: string[];
  comments: Comments;
}
export interface Oneof extends Pos {
  name: string;
  fields: Field[];
  options: string[];
  comments: Comments;
}
export interface Enum extends Pos {
  name: string;
  values: EnumValue[];
  reserved: Reserved[];
  options: string[];
  comments: Comments;
}
export type MsgItem =
  | { k: "field"; f: Field }
  | { k: "oneof"; o: Oneof }
  | { k: "msg"; m: Msg }
  | { k: "enum"; e: Enum }
  | { k: "reserved"; r: Reserved }
  | { k: "option"; text: string; comments: Comments }
  | { k: "extensions"; text: string; comments: Comments }
  | { k: "extend"; type: string; fields: Field[]; comments: Comments };
export interface Msg extends Pos {
  name: string;
  items: MsgItem[];
  comments: Comments;
}
export interface Rpc extends Pos {
  name: string;
  req: string;
  res: string;
  reqStream: boolean;
  resStream: boolean;
  options: string[];
  comments: Comments;
}
export interface Service extends Pos {
  name: string;
  rpcs: Rpc[];
  options: string[];
  comments: Comments;
}
export interface ProtoFile {
  syntax: string | null;
  syntaxPos?: Pos;
  edition?: string;
  package?: string;
  packagePos?: Pos;
  imports: { path: string; mod?: "public" | "weak"; line: number; col: number }[];
  options: { text: string; comments: Comments }[];
  /** Top-level definitions in source order. */
  defs: (
    | { k: "msg"; m: Msg }
    | { k: "enum"; e: Enum }
    | { k: "service"; s: Service }
    | { k: "extend"; type: string; fields: Field[]; comments: Comments }
  )[];
  headComments: Comments;
}

export class ProtoSyntaxError extends Error {
  constructor(
    message: string,
    public line: number,
    public col: number,
  ) {
    super(message);
  }
}

interface Tok extends Pos {
  t: "id" | "num" | "str" | "sym" | "eof";
  v: string;
  lead: string[];
  trail?: string;
}

export const MAX_PROTO_CHARS = 1_000_000;
export const MAX_DEPTH = 32;

function tokenize(src: string): Tok[] {
  if (src.length > MAX_PROTO_CHARS) throw new ProtoSyntaxError("schema is too large", 1, 1);
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  let pending: string[] = [];
  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else col++;
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\r" || c === "\n" || c === "\uFEFF") {
      adv();
      continue;
    }
    if (c === "/" && src[i + 1] === "/") {
      const start = i;
      const l0 = line;
      while (i < src.length && src[i] !== "\n") adv();
      const text = src.slice(start, i).replace(/\s+$/, "");
      const last = toks[toks.length - 1];
      if (last && last.line === l0 && last.t === "sym" && (last.v === ";" || last.v === "{") && last.trail === undefined) last.trail = text;
      else pending.push(text);
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const start = i;
      const l0 = line;
      const c0 = col;
      adv(2);
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) adv();
      if (i >= src.length) throw new ProtoSyntaxError("unterminated block comment", l0, c0);
      adv(2);
      pending.push(src.slice(start, i));
      continue;
    }
    const t0: Pos = { line, col };
    if (/[A-Za-z_]/.test(c)) {
      const s = i;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) adv();
      toks.push({ t: "id", v: src.slice(s, i), ...t0, lead: pending });
    } else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const s = i;
      while (i < src.length && /[0-9A-Za-z_.+-]/.test(src[i])) {
        // stop a sign that is not part of an exponent
        if ((src[i] === "+" || src[i] === "-") && !/[eE]/.test(src[i - 1])) break;
        adv();
      }
      toks.push({ t: "num", v: src.slice(s, i), ...t0, lead: pending });
    } else if (c === '"' || c === "'") {
      const s = i;
      adv();
      while (i < src.length && src[i] !== c) {
        if (src[i] === "\n") throw new ProtoSyntaxError("unterminated string", t0.line, t0.col);
        if (src[i] === "\\") adv();
        adv();
      }
      if (i >= src.length) throw new ProtoSyntaxError("unterminated string", t0.line, t0.col);
      adv();
      toks.push({ t: "str", v: src.slice(s, i), ...t0, lead: pending });
    } else if ("{}[]()<>;=,.:+-/@".includes(c)) {
      adv();
      toks.push({ t: "sym", v: c, ...t0, lead: pending });
    } else throw new ProtoSyntaxError(`unexpected character ${JSON.stringify(c)}`, line, col);
    pending = [];
    if (toks.length > 400_000) throw new ProtoSyntaxError("schema has too many tokens", line, col);
  }
  toks.push({ t: "eof", v: "", line, col, lead: pending });
  return toks;
}

const SCALARS = new Set([
  "double",
  "float",
  "int32",
  "int64",
  "uint32",
  "uint64",
  "sint32",
  "sint64",
  "fixed32",
  "fixed64",
  "sfixed32",
  "sfixed64",
  "bool",
  "string",
  "bytes",
]);
export const isScalar = (t: string): boolean => SCALARS.has(t);

export function parseProto(src: string): ProtoFile {
  const toks = tokenize(src);
  let p = 0;
  const peek = (o = 0): Tok => toks[Math.min(p + o, toks.length - 1)];
  const here = (): string => {
    const t = peek();
    return t.t === "eof" ? "end of file" : `"${t.v.length > 30 ? t.v.slice(0, 30) + "..." : t.v}"`;
  };
  const err = (msg: string, t: Tok = peek()): never => {
    throw new ProtoSyntaxError(msg, t.line, t.col);
  };
  const next = (): Tok => toks[p++] ?? toks[toks.length - 1];
  const isSym = (v: string, o = 0): boolean => peek(o).t === "sym" && peek(o).v === v;
  const isId = (v: string, o = 0): boolean => peek(o).t === "id" && peek(o).v === v;
  const expectSym = (v: string): Tok => (isSym(v) ? next() : err(`expected "${v}" but found ${here()}`));
  const expectId = (what: string): Tok => (peek().t === "id" ? next() : err(`expected ${what} but found ${here()}`));
  const comments = (t: Tok, end?: Tok): Comments => ({ lead: t.lead, ...(end?.trail ? { trail: end.trail } : {}) });
  const fullName = (): string => {
    let s = "";
    if (isSym(".")) s += next().v;
    s += expectId("a type name").v;
    while (isSym(".") && peek(1).t === "id") {
      next();
      s += "." + next().v;
    }
    return s;
  };
  const intLit = (): number => {
    let neg = false;
    if (isSym("-")) {
      next();
      neg = true;
    } else if (isSym("+")) next();
    const t = peek();
    if (t.t !== "num") return err(`expected a number but found ${here()}`);
    next();
    const m = /^(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)$/.exec(t.v);
    if (!m) return err(`"${t.v}" is not a valid integer`, t);
    const n = t.v.startsWith("0x") || t.v.startsWith("0X") ? parseInt(t.v, 16) : /^0[0-7]+$/.test(t.v) ? parseInt(t.v, 8) : Number(t.v);
    return neg ? -n : n;
  };
  const joinTokens = (ts: Tok[]): string => {
    let s = "";
    ts.forEach((t, i) => {
      const prev = ts[i - 1];
      if (t.v === "=") s += " = ";
      else if (t.v === ":") s += ": ";
      else if (t.v === ",") s += ", ";
      else if (t.v === "{") s += (s && !s.endsWith(" ") ? " " : "") + "{ ";
      else if (t.v === "}") s += " }";
      else {
        if (prev && (prev.t === "id" || prev.t === "num" || prev.t === "str") && (t.t === "id" || t.t === "num" || t.t === "str")) s += " ";
        s += t.v;
      }
    });
    return s
      .replace(/\{ {2}/g, "{ ")
      .replace(/ {2,}/g, " ")
      .trim();
  };
  /** Collects tokens up to (not including) a top-level `end` symbol, balancing braces and brackets. */
  const collectUntil = (ends: string[]): Tok[] => {
    const out: Tok[] = [];
    let depth = 0;
    for (;;) {
      const t = peek();
      if (t.t === "eof") return err("unexpected end of file");
      if (depth === 0 && t.t === "sym" && ends.includes(t.v)) return out;
      if (t.t === "sym" && "{[(".includes(t.v)) depth++;
      if (t.t === "sym" && "}])".includes(t.v)) depth--;
      out.push(next());
      if (out.length > 50_000) err("option value too long");
    }
  };
  const fieldOptions = (): string[] => {
    if (!isSym("[")) return [];
    next();
    const opts: string[] = [];
    for (;;) {
      const ts = collectUntil([",", "]"]);
      if (!ts.length) err("empty option");
      opts.push(joinTokens(ts));
      if (isSym(",")) next();
      else break;
    }
    expectSym("]");
    return opts;
  };
  const optionStatement = (): string => {
    next(); // option
    const ts = collectUntil([";"]);
    if (!ts.length) err("expected an option name");
    expectSym(";");
    return joinTokens(ts);
  };
  const reserved = (): Reserved => {
    const kw = next();
    const r: Reserved = { ranges: [], names: [], line: kw.line, col: kw.col, comments: { lead: kw.lead } };
    if (peek().t === "str") {
      for (;;) {
        const s = next();
        if (s.t !== "str") return err("expected a quoted field name", s);
        r.names.push(s.v.slice(1, -1));
        if (isSym(",")) next();
        else break;
      }
    } else if (peek().t === "id") {
      // editions style: reserved foo, bar;
      for (;;) {
        r.names.push(expectId("a name").v);
        if (isSym(",")) next();
        else break;
      }
    } else {
      for (;;) {
        const a = intLit();
        let b = a;
        if (isId("to")) {
          next();
          if (isId("max")) {
            next();
            b = 536870911;
          } else b = intLit();
        }
        r.ranges.push([a, b]);
        if (isSym(",")) next();
        else break;
      }
    }
    const end = expectSym(";");
    if (end.trail) r.comments.trail = end.trail;
    return r;
  };
  const field = (inOneof?: string): Field => {
    const first = peek();
    let label: Field["label"];
    if (!inOneof && peek().t === "id" && ["optional", "repeated", "required"].includes(peek().v) && peek(1).t !== "sym")
      label = next().v as Field["label"];
    else if (!inOneof && peek().t === "id" && ["optional", "repeated", "required"].includes(peek().v) && isSym(".", 1))
      label = next().v as Field["label"];
    if (isId("group")) err("groups are deprecated and not supported");
    let type: string;
    let map: Field["map"];
    if (isId("map") && isSym("<", 1)) {
      next();
      next();
      const k = fullName();
      expectSym(",");
      const v = fullName();
      expectSym(">");
      map = { key: k, value: v };
      type = `map<${k}, ${v}>`;
    } else type = fullName();
    const nameTok = expectId("a field name");
    expectSym("=");
    const number = intLit();
    const options = fieldOptions();
    const end = expectSym(";");
    return {
      label,
      type,
      name: nameTok.v,
      number,
      options,
      map,
      ...(inOneof ? { oneof: inOneof } : {}),
      line: nameTok.line,
      col: nameTok.col,
      comments: comments(first, end),
    };
  };
  const messageBody = (depth: number, owner: string): MsgItem[] => {
    if (depth > MAX_DEPTH) err(`messages are nested deeper than ${MAX_DEPTH} levels`);
    const items: MsgItem[] = [];
    while (!isSym("}")) {
      const t = peek();
      if (t.t === "eof") err(`missing "}" to close ${owner}`);
      if (isSym(";")) {
        next();
        continue;
      }
      if (isId("message")) items.push({ k: "msg", m: message(depth + 1) });
      else if (isId("enum")) items.push({ k: "enum", e: enumDef() });
      else if (isId("option")) {
        const lead = peek().lead;
        const text = optionStatement();
        items.push({ k: "option", text, comments: { lead } });
      } else if (isId("reserved")) items.push({ k: "reserved", r: reserved() });
      else if (isId("extensions")) {
        const lead = next().lead;
        const ts = collectUntil([";"]);
        expectSym(";");
        items.push({ k: "extensions", text: joinTokens(ts), comments: { lead } });
      } else if (isId("extend")) {
        const lead = next().lead;
        const type = fullName();
        expectSym("{");
        const fs: Field[] = [];
        while (!isSym("}")) {
          if (peek().t === "eof") err('missing "}" to close extend');
          fs.push(field());
        }
        expectSym("}");
        items.push({ k: "extend", type, fields: fs, comments: { lead } });
      } else if (isId("oneof")) {
        const kw = next();
        const name = expectId("a oneof name");
        expectSym("{");
        const o: Oneof = { name: name.v, fields: [], options: [], line: name.line, col: name.col, comments: comments(kw) };
        while (!isSym("}")) {
          if (peek().t === "eof") err(`missing "}" to close oneof ${name.v}`);
          if (isSym(";")) next();
          else if (isId("option")) o.options.push(optionStatement());
          else o.fields.push(field(name.v));
        }
        expectSym("}");
        items.push({ k: "oneof", o });
      } else if (isSym("}")) break;
      else items.push({ k: "field", f: field() });
    }
    return items;
  };
  const message = (depth: number): Msg => {
    const kw = next();
    const name = expectId("a message name");
    const open = expectSym("{");
    const m: Msg = {
      name: name.v,
      items: [],
      line: name.line,
      col: name.col,
      comments: { lead: kw.lead, ...(open.trail ? { trail: open.trail } : {}) },
    };
    m.items = messageBody(depth, `message ${name.v}`);
    expectSym("}");
    return m;
  };
  const enumDef = (): Enum => {
    const kw = next();
    const name = expectId("an enum name");
    const open = expectSym("{");
    const e: Enum = {
      name: name.v,
      values: [],
      reserved: [],
      options: [],
      line: name.line,
      col: name.col,
      comments: { lead: kw.lead, ...(open.trail ? { trail: open.trail } : {}) },
    };
    while (!isSym("}")) {
      const t = peek();
      if (t.t === "eof") err(`missing "}" to close enum ${name.v}`);
      if (isSym(";")) next();
      else if (isId("option")) e.options.push(optionStatement());
      else if (isId("reserved")) e.reserved.push(reserved());
      else {
        const first = peek();
        const vn = expectId("an enum value name");
        expectSym("=");
        const number = intLit();
        const options = fieldOptions();
        const end = expectSym(";");
        e.values.push({ name: vn.v, number, options, line: vn.line, col: vn.col, comments: comments(first, end) });
      }
    }
    expectSym("}");
    return e;
  };
  const service = (): Service => {
    const kw = next();
    const name = expectId("a service name");
    const open = expectSym("{");
    const s: Service = {
      name: name.v,
      rpcs: [],
      options: [],
      line: name.line,
      col: name.col,
      comments: { lead: kw.lead, ...(open.trail ? { trail: open.trail } : {}) },
    };
    while (!isSym("}")) {
      if (peek().t === "eof") err(`missing "}" to close service ${name.v}`);
      if (isSym(";")) next();
      else if (isId("option")) s.options.push(optionStatement());
      else if (isId("rpc")) {
        const rk = next();
        const rn = expectId("an rpc name");
        expectSym("(");
        const reqStream = isId("stream") && peek(1).t !== "sym" ? (next(), true) : isId("stream") && isSym(".", 1) ? (next(), true) : false;
        const req = fullName();
        expectSym(")");
        if (!isId("returns")) err(`expected "returns" but found ${here()}`);
        next();
        expectSym("(");
        const resStream = isId("stream") && (peek(1).t !== "sym" || isSym(".", 1)) ? (next(), true) : false;
        const res = fullName();
        expectSym(")");
        const rpc: Rpc = {
          name: rn.v,
          req,
          res,
          reqStream,
          resStream,
          options: [],
          line: rn.line,
          col: rn.col,
          comments: { lead: rk.lead },
        };
        if (isSym("{")) {
          next();
          while (!isSym("}")) {
            if (peek().t === "eof") err("missing } in rpc body");
            if (isSym(";")) next();
            else if (isId("option")) rpc.options.push(optionStatement());
            else err(`unexpected ${here()} in rpc body`);
          }
          const close = expectSym("}");
          if (close.trail) rpc.comments.trail = close.trail;
        } else {
          const end = expectSym(";");
          if (end.trail) rpc.comments.trail = end.trail;
        }
        s.rpcs.push(rpc);
      } else err(`unexpected ${here()} in service ${name.v}`);
    }
    expectSym("}");
    return s;
  };

  const file: ProtoFile = { syntax: null, imports: [], options: [], defs: [], headComments: { lead: [] } };
  if (toks[0]?.lead.length) file.headComments = { lead: toks[0].lead };
  while (peek().t !== "eof") {
    const t = peek();
    if (isSym(";")) {
      next();
      continue;
    }
    if (t.t !== "id") err(`unexpected ${here()}`);
    switch (t.v) {
      case "syntax":
      case "edition": {
        next();
        expectSym("=");
        const s = next();
        if (s.t !== "str") err("expected a quoted syntax string", s);
        if (t.v === "edition") file.edition = s.v.slice(1, -1);
        else file.syntax = s.v.slice(1, -1);
        file.syntaxPos = { line: t.line, col: t.col };
        expectSym(";");
        break;
      }
      case "package": {
        next();
        file.package = fullName();
        file.packagePos = { line: t.line, col: t.col };
        expectSym(";");
        break;
      }
      case "import": {
        next();
        let mod: "public" | "weak" | undefined;
        if (isId("public") || isId("weak")) mod = next().v as "public" | "weak";
        const s = next();
        if (s.t !== "str") err("expected a quoted import path", s);
        file.imports.push({ path: s.v.slice(1, -1), mod, line: t.line, col: t.col });
        expectSym(";");
        break;
      }
      case "option": {
        const text = optionStatement();
        file.options.push({ text, comments: { lead: t.lead } });
        break;
      }
      case "message":
        file.defs.push({ k: "msg", m: message(1) });
        break;
      case "enum":
        file.defs.push({ k: "enum", e: enumDef() });
        break;
      case "service":
        file.defs.push({ k: "service", s: service() });
        break;
      case "extend": {
        next();
        const type = fullName();
        expectSym("{");
        const fs: Field[] = [];
        while (!isSym("}")) {
          if (peek().t === "eof") err('missing "}" to close extend');
          fs.push(field());
        }
        expectSym("}");
        file.defs.push({ k: "extend", type, fields: fs, comments: { lead: t.lead } });
        break;
      }
      default:
        err(`unexpected ${here()} at the top level (expected message, enum, service, import, package or option)`);
    }
  }
  return file;
}

/* ------------------------------------------------------------------ helpers over the AST */

export const msgFields = (m: Msg): Field[] => m.items.flatMap((i) => (i.k === "field" ? [i.f] : i.k === "oneof" ? i.o.fields : []));
export const msgNested = (m: Msg): Msg[] => m.items.flatMap((i) => (i.k === "msg" ? [i.m] : []));
export const msgEnums = (m: Msg): Enum[] => m.items.flatMap((i) => (i.k === "enum" ? [i.e] : []));
export const msgReserved = (m: Msg): Reserved[] => m.items.flatMap((i) => (i.k === "reserved" ? [i.r] : []));
export const topMsgs = (f: ProtoFile): Msg[] => f.defs.flatMap((d) => (d.k === "msg" ? [d.m] : []));
export const topEnums = (f: ProtoFile): Enum[] => f.defs.flatMap((d) => (d.k === "enum" ? [d.e] : []));
export const topServices = (f: ProtoFile): Service[] => f.defs.flatMap((d) => (d.k === "service" ? [d.s] : []));
export const protoSyntax = (f: ProtoFile): "proto2" | "proto3" | "edition" =>
  f.edition ? "edition" : f.syntax === "proto3" ? "proto3" : "proto2";

/** All messages and enums by fully-qualified name (package + nesting). */
export function indexSymbols(f: ProtoFile): { msgs: Map<string, Msg>; enums: Map<string, Enum>; services: Map<string, Service> } {
  const msgs = new Map<string, Msg>();
  const enums = new Map<string, Enum>();
  const services = new Map<string, Service>();
  const pkg = f.package ? f.package + "." : "";
  const walk = (m: Msg, prefix: string) => {
    msgs.set(prefix + m.name, m);
    for (const n of msgNested(m)) walk(n, `${prefix}${m.name}.`);
    for (const e of msgEnums(m)) enums.set(`${prefix}${m.name}.${e.name}`, e);
  };
  for (const d of f.defs) {
    if (d.k === "msg") walk(d.m, pkg);
    else if (d.k === "enum") enums.set(pkg + d.e.name, d.e);
    else if (d.k === "service") services.set(pkg + d.s.name, d.s);
  }
  return { msgs, enums, services };
}
