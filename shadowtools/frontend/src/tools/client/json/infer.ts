/* JSON Tools: one shared type inference for every code generator. It reads the WHOLE sample (every item of every array),
 * merges what it sees, and hands each language renderer the same model of classes and fields. */
import { J, isObj } from "./core";

export type TRef =
  | { k: "string" }
  | { k: "int" }
  | { k: "float" }
  | { k: "bool" }
  | { k: "any" }
  | { k: "date" }
  | { k: "arr"; of: TRef }
  | { k: "obj"; name: string };
export interface FieldDef {
  key: string;
  name: string;
  type: TRef;
  optional: boolean;
  nullable: boolean;
}
export interface ClassDef {
  name: string;
  fields: FieldDef[];
}
export interface Model {
  root: TRef;
  classes: ClassDef[];
}

interface Shape {
  count: number;
  kinds: Set<string>;
  fields?: Map<string, Shape>;
  item?: Shape;
  nulls: number;
  ints: number;
  floats: number;
}
const newShape = (): Shape => ({ count: 0, kinds: new Set(), nulls: 0, ints: 0, floats: 0 });
const ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function add(s: Shape, v: J, depth: number): void {
  s.count++;
  if (depth > 100) {
    s.kinds.add("any");
    return;
  }
  if (v === null) {
    s.nulls++;
    s.kinds.add("null");
  } else if (typeof v === "boolean") s.kinds.add("bool");
  else if (typeof v === "number") {
    s.kinds.add("num");
    if (Number.isInteger(v)) s.ints++;
    else s.floats++;
  } else if (typeof v === "string") {
    s.kinds.add(ISO.test(v) ? "date" : "string");
    if (!ISO.test(v)) s.kinds.add("plainstring");
  } else if (Array.isArray(v)) {
    s.kinds.add("arr");
    s.item ??= newShape();
    for (const x of v) add(s.item, x, depth + 1);
  } else if (isObj(v)) {
    s.kinds.add("obj");
    s.fields ??= new Map();
    for (const k of Object.keys(v)) {
      let f = s.fields.get(k);
      if (!f) {
        f = newShape();
        s.fields.set(k, f);
      }
      add(f, v[k], depth + 1);
    }
  }
}

export const singular = (w: string) =>
  /ies$/i.test(w)
    ? w.replace(/ies$/i, "y")
    : /(ss|us|is)$/i.test(w)
      ? w
      : /(ses|xes|zes|ches|shes)$/i.test(w)
        ? w.replace(/es$/i, "")
        : /s$/i.test(w) && w.length > 3
          ? w.slice(0, -1)
          : w;
export const wordsOf = (s: string): string[] =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
export const pascal = (s: string) =>
  wordsOf(s)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

export interface InferOptions {
  rootName: string;
  dates: boolean;
}

export function inferModel(value: J, opt: InferOptions): Model {
  const shape = newShape();
  add(shape, value, 0);
  const classes: ClassDef[] = [];
  const used = new Set<string>();
  const uniqueName = (base: string) => {
    let n = pascal(base) || "Item";
    if (/^\d/.test(n)) n = "N" + n;
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
    for (let i = 2; ; i++)
      if (!used.has(n + i)) {
        used.add(n + i);
        return n + i;
      }
  };
  const conv = (s: Shape, hint: string): { t: TRef; nullable: boolean } => {
    const nullable = s.kinds.has("null");
    const kinds = [...s.kinds].filter((k) => k !== "null" && k !== "plainstring");
    if (kinds.length === 0) return { t: { k: "any" }, nullable: true };
    const hasStr = s.kinds.has("plainstring") || (s.kinds.has("date") && !opt.dates);
    const kk = new Set(kinds.map((k) => (k === "date" && !opt.dates ? "string" : k)));
    if (kk.size > 1) return { t: { k: "any" }, nullable };
    const only = [...kk][0];
    void hasStr;
    if (only === "bool") return { t: { k: "bool" }, nullable };
    if (only === "num") return { t: { k: s.floats > 0 ? "float" : "int" }, nullable };
    if (only === "string") return { t: { k: "string" }, nullable };
    if (only === "date") return s.kinds.has("plainstring") ? { t: { k: "string" }, nullable } : { t: { k: "date" }, nullable };
    if (only === "arr") {
      const inner = s.item ? conv(s.item, singular(hint)) : { t: { k: "any" } as TRef, nullable: false };
      return { t: { k: "arr", of: inner.t }, nullable };
    }
    if (only === "obj") {
      const name = uniqueName(hint);
      const def: ClassDef = { name, fields: [] };
      classes.push(def);
      for (const [key, fs] of s.fields ?? []) {
        const c = conv(fs, key);
        def.fields.push({ key, name: key, type: c.t, optional: fs.count < s.count, nullable: c.nullable });
      }
      return { t: { k: "obj", name }, nullable };
    }
    return { t: { k: "any" }, nullable };
  };
  const root = conv(shape, opt.rootName || "Root");
  // the first class pushed is the deepest child; put the root class first for readability
  classes.sort((a, b) =>
    a.name === (root.t.k === "obj" ? root.t.name : "") ? -1 : b.name === (root.t.k === "obj" ? root.t.name : "") ? 1 : 0,
  );
  return { root: root.t, classes };
}

export const RESERVED: Record<string, string[]> = {
  ts: "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with let static yield await implements interface package private protected public".split(
    " ",
  ),
  java: "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record var".split(
    " ",
  ),
  python:
    "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(
      " ",
    ),
  go: "break default func interface select case defer go map struct chan else goto package switch const fallthrough if range type continue for import return var".split(
    " ",
  ),
  kotlin:
    "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(
      " ",
    ),
  dart: "abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for Function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield".split(
    " ",
  ),
  cs: "abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while record".split(
    " ",
  ),
  cpp: "alignas alignof and asm auto bool break case catch char class const constexpr continue decltype default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator or private protected public register return short signed sizeof static struct switch template this throw true try typedef typeid typename union unsigned using virtual void volatile while xor".split(
    " ",
  ),
  php: "abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield".split(
    " ",
  ),
  swift:
    "associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as Any catch false is nil super self Self throw throws true try".split(
      " ",
    ),
  rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final macro override priv typeof unsized virtual yield try".split(
    " ",
  ),
  ruby: "BEGIN END alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield".split(
    " ",
  ),
  scala:
    "abstract case catch class def do else extends false final finally for forSome if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield".split(
      " ",
    ),
  groovy:
    "abstract as assert boolean break byte case catch char class const continue def default do double else enum extends false final finally float for goto if implements import in instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this threadsafe throw throws transient true try void volatile while".split(
      " ",
    ),
  elixir: "after and catch do else end false fn in nil not or rescue true when".split(" "),
  haskell:
    "case class data default deriving do else foreign if import in infix infixl infixr instance let module newtype of then type where".split(
      " ",
    ),
  vb: "AddHandler AddressOf Alias And AndAlso As Boolean ByRef Byte ByVal Call Case Catch CBool Char Class Const Continue Date Decimal Declare Default Delegate Dim Do Double Each Else ElseIf End Enum Erase Error Event Exit False Finally For Friend Function Get GoTo If Implements Imports In Integer Interface Is Let Lib Like Long Loop Me Mod Module Namespace New Next Not Nothing Object Of On Operator Option Optional Or OrElse Overloads Overrides Private Property Protected Public RaiseEvent ReadOnly ReDim Rem Resume Return Select Set Shadows Shared Short Single Static Step Stop String Structure Sub Then Throw To True Try TypeOf Variant Wend When While With WriteOnly Xor".split(
    " ",
  ),
  objc: "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while id self super nil Nil YES NO BOOL class".split(
    " ",
  ),
  lua: "and break do else elseif end false for function goto if in local nil not or repeat return then true until while".split(" "),
  perl: "if else elsif unless while until for foreach do sub my our local return last next redo package use no require".split(" "),
  r: "if else repeat while function for next break TRUE FALSE NULL Inf NaN NA".split(" "),
  sql: "select from where insert update delete table index order group by user key primary references check default create drop alter column values into set join left right inner outer on as and or not null is in like between limit offset union all distinct having case when then else end".split(
    " ",
  ),
};
const reservedSets = new Map<string, Set<string>>();
const isReserved = (lang: string, n: string) => {
  let s = reservedSets.get(lang);
  if (!s) {
    s = new Set(RESERVED[lang] ?? []);
    reservedSets.set(lang, s);
  }
  return s.has(n);
};

export type Style = "camel" | "pascal" | "snake" | "keep" | "constant";
/** A safe identifier from a JSON key for one language. */
export function ident(key: string, style: Style, lang: string, ascii = false): string {
  let n = key;
  if (ascii) n = [...n].map((c) => (c.charCodeAt(0) < 128 ? c : "u" + c.codePointAt(0)!.toString(16))).join("");
  const w = wordsOf(n);
  if (style === "camel") n = w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1) : x[0].toLowerCase() + x.slice(1))).join("");
  else if (style === "pascal") n = w.map((x) => x[0].toUpperCase() + x.slice(1)).join("");
  else if (style === "snake") n = w.map((x) => x.toLowerCase()).join("_");
  else if (style === "constant") n = w.map((x) => x.toUpperCase()).join("_");
  else n = n.replace(/[^\p{L}\p{N}_$]/gu, "_");
  if (!n) n = "field";
  if (/^\d/.test(n)) n = "_" + n;
  if (isReserved(lang, n)) n = n + "_";
  return n;
}
export const q = (s: string) => JSON.stringify(s);
