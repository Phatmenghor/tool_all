/* Shared helpers for the code generators: identifier validation (nothing user typed is ever interpolated raw), naming per language,
 * generated-file headers and the option set every language tool shares. */
import { khActive } from "./kh-words";
import type { Opts } from "../../shared/opts";
import { fail } from "./errors";
import { opt, selD } from "./listops";
import type { IdOption } from "./spec";

export type Lang =
  "java" | "javascript" | "typescript" | "python" | "csharp" | "kotlin" | "go" | "rust" | "php" | "ruby" | "swift" | "dart";
export type Feature = "v4" | "v7" | "v5" | "parse" | "format";
export const FEATURES: readonly Feature[] = ["v4", "v7", "v5", "parse", "format"];

const words = (s: string) => new Set(s.split(" "));
const RESERVED: Record<Lang, Set<string>> = {
  java: words(
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield sealed permits _",
  ),
  javascript: words(
    "await break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield async of undefined NaN Infinity",
  ),
  typescript: words(
    "abstract any as asserts await bigint boolean break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface is keyof let module namespace never new null number object of package private protected public readonly require return satisfies set static string super switch symbol this throw true try type typeof undefined unique unknown var void while with yield async",
  ),
  python: words(
    "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case",
  ),
  csharp: words(
    "abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while record",
  ),
  kotlin: words(
    "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while by catch constructor delegate dynamic field file finally get import init param property receiver set setparam value where",
  ),
  go: words(
    "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var any bool byte error int string uint nil true false iota",
  ),
  rust: words(
    "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final macro override priv try typeof unsized virtual yield",
  ),
  php: words(
    "abstract and array as break callable case catch class clone const continue declare default die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield self parent true false null int float bool string iterable object mixed never void",
  ),
  ruby: words(
    "BEGIN END alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield",
  ),
  swift: words(
    "associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private precedencegroup protocol public rethrows static struct subscript typealias var break case catch continue default defer do else fallthrough for guard if in repeat return throw switch where while Any as await false is nil self Self super throws true try",
  ),
  dart: words(
    "abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for Function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield",
  ),
};

const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
export const PLACEHOLDER = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}...` : s);

/** A plain ASCII identifier that is not a reserved word of the language. Anything else is refused, never escaped. */
export function ident(lang: Lang, value: string, what: string): string {
  const v = value.trim();
  if (!IDENT.test(v) || RESERVED[lang].has(v)) fail("invalidIdentifier", { name: PLACEHOLDER(v), field: what, language: lang });
  return v;
}

/** A dotted package or namespace (java, kotlin, csharp), a backslash path (php) or a single lower-case segment (go). */
export function qualified(lang: Lang, value: string, what: string): string {
  const v = value.trim();
  if (v === "") return v;
  const sep = lang === "php" ? "\\" : ".";
  const parts = v.split(sep);
  if (lang === "go" ? parts.length !== 1 || !/^[a-z][a-z0-9_]{0,63}$/.test(v) : parts.length > 8)
    fail("invalidIdentifier", { name: PLACEHOLDER(v), field: what, language: lang });
  parts.forEach((p) => ident(lang, p, what));
  return v;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
const SUFFIX: Record<string, string> = { v4: "V4", v7: "V7", v5: "V5", parse: "Parse", valid: "IsValid", format: "Format" };

/** Function name for a feature in the casing the language uses: snake_case, PascalCase or camelCase. */
export function fnName(lang: Lang, prefix: string, key: keyof typeof SUFFIX): string {
  if (lang === "python" || lang === "ruby" || lang === "rust") return `${snake(prefix)}_${snake(SUFFIX[key])}`;
  const name = (lang === "go" || lang === "csharp" ? cap(prefix) : low(prefix)) + SUFFIX[key];
  return ident(lang, name, "functionPrefix");
}

export function genHeader(lang: Lang, lines: string[], uuidNote = true): string {
  const c = lang === "python" || lang === "ruby" ? "#" : "//";
  const all = [
    khActive() ? "បង្កើតដោយឧបករណ៍បង្កើត UUID និង ID របស់ Learning Mode។" : "Generated by Learning Mode UUID & ID Generators.",
    ...lines,
    ...(uuidNote
      ? [
          khActive()
            ? "UUID ជាលេខសម្គាល់ មិនមែនជាព័ត៌មានសម្ងាត់ទេ។ UUID ចៃដន្យអាចស្ទួនគ្នា ទោះបីជាកម្រខ្លាំងក៏ដោយ។ ប្រើលក្ខខណ្ឌ UNIQUE នៅពេលចាំបាច់។"
            : "UUIDs are identifiers, not secrets. Random UUIDs are not guaranteed unique: a collision is possible, though negligible, so keep a unique constraint where it matters.",
        ]
      : []),
  ];
  return all.map((l) => `${c} ${l}`).join("\n");
}

export const RFC_LINE = "Follows RFC 9562: v4 random, v5 SHA-1 name-based, v7 Unix-epoch time-ordered (48-bit millisecond timestamp).";

export interface Ctx {
  lang: Lang;
  style: "function" | "class" | "snippet";
  className: string;
  packageName: string;
  prefix: string;
  source: string;
  runtime: string;
  has: Record<Feature, boolean>;
  n: (key: keyof typeof SUFFIX) => string;
}

export interface Block {
  /** The feature that includes this block, or helper blocks that list the features needing them. */
  f?: Feature;
  needs?: Feature[];
  lines: string[];
  /** Self-contained statements used by the snippet style. */
  snippet?: string[];
}

export const indent = (lines: string[], n = 4): string[] => lines.map((l) => (l === "" ? l : " ".repeat(n) + l));

/** Blocks of the enabled features (plus the helpers they need), joined with blank lines. */
export function select(c: Ctx, blocks: Block[]): Block[] {
  return blocks.filter((b) => (b.f ? c.has[b.f] : (b.needs ?? []).some((f) => c.has[f])));
}

/** Template lines: drops the leading and trailing newline of a template literal. */
export const L = (s: string): string[] => s.replace(/^\n/, "").replace(/\n$/, "").split("\n");

export const joinBlocks = (parts: string[][]): string => parts.map((p) => p.join("\n")).join("\n\n");

/** Snippet style: one commented, self-contained statement group per feature. */
export function snippetText(c: Ctx, blocks: Block[], comment: string): string {
  const parts = select(c, blocks)
    .filter((b) => b.f)
    .map((b) => [`${comment} ${b.f}`, ...(b.snippet ?? b.lines)]);
  return joinBlocks(parts);
}

const pairs = {
  style: [
    "Code shape: standalone functions, a class that groups them, or a bare snippet of statements.",
    "រូបរាងកូដ៖ អនុគមន៍ឯករាជ្យ ថ្នាក់ដែលដាក់ពួកវាជាក្រុម ឬ snippet នៃសេចក្តីថ្លែងសុទ្ធ។",
  ],
  className: [
    "Class or holder name (letters, digits and underscore; reserved words are refused).",
    "ឈ្មោះថ្នាក់ ឬអ្នកកាន់ (អក្សរ ខ្ទង់ និង underscore; ពាក្យបម្រុងទុកត្រូវបានបដិសេធ)។",
  ],
  packageName: ["Package or namespace of the generated file; empty omits it.", "package ឬ namespace នៃឯកសារដែលបានបង្កើត; ទទេមិនដាក់។"],
  functionPrefix: [
    "Prefix of the generated function names, for example uuid gives uuidV4.",
    "បុព្វបទនៃឈ្មោះអនុគមន៍ដែលបានបង្កើត ឧទាហរណ៍ uuid ផ្តល់ uuidV4។",
  ],
  includeV4: ["Include the random v4 generator.", "រួមបញ្ចូលម៉ាស៊ីនបង្កើត v4 ចៃដន្យ។"],
  includeV7: ["Include the time-ordered v7 generator.", "រួមបញ្ចូលម៉ាស៊ីនបង្កើត v7 តាមលំដាប់ពេលវេលា។"],
  includeV5: ["Include the SHA-1 name-based v5 generator.", "រួមបញ្ចូលម៉ាស៊ីនបង្កើត v5 តាមឈ្មោះ SHA-1។"],
  includeParse: ["Include strict parsing and validation.", "រួមបញ្ចូលការអាន និងការផ្ទៀងផ្ទាត់តឹងរឹង។"],
  includeFormat: ["Include a formatter (upper case, compact, braces, URN).", "រួមបញ្ចូលអ្នករៀបទម្រង់ (អក្សរធំ បង្ហាប់ វង់ក្រចក URN)។"],
} as const;

export interface LangSpec {
  /** Offers a package option (java, kotlin, csharp, go, php). */
  pkg?: { def: string };
  sources?: { values: readonly string[]; def: string; desc: readonly [string, string] };
  runtimes?: boolean;
  defaultClass?: string;
}

export function langOptions(s: LangSpec): IdOption[] {
  const list: IdOption[] = [
    selD("style", ["function", "class", "snippet"], "function", pairs.style),
    opt("className", "text", pairs.className, { default: s.defaultClass ?? "UuidTools" }),
  ];
  if (s.pkg) list.push(opt("packageName", "text", pairs.packageName, { default: s.pkg.def }));
  list.push(opt("functionPrefix", "text", pairs.functionPrefix, { default: "uuid" }));
  if (s.sources) list.push(selD("source", s.sources.values, s.sources.def, s.sources.desc));
  if (s.runtimes)
    list.push(
      selD("runtime", ["node", "browser"], "node", [
        "Where the code runs: Node.js (node:crypto) or a browser (Web Crypto).",
        "កន្លែងដែលកូដដំណើរការ៖ Node.js (node:crypto) ឬកម្មវិធីរុករក (Web Crypto)។",
      ]),
    );
  for (const f of FEATURES) {
    const name = f === "parse" ? "includeParse" : f === "format" ? "includeFormat" : `include${f.toUpperCase()}`;
    list.push(opt(name, "boolean", pairs[name as keyof typeof pairs], { default: true }));
  }
  return list;
}

export function ctxOf(lang: Lang, o: Opts, s: LangSpec): Ctx {
  const style = o.choice("style", ["function", "class", "snippet"] as const, "function");
  const prefix = ident(lang, o.str("functionPrefix", "uuid", false, null, 100) ?? "uuid", "functionPrefix");
  const has = {
    v4: o.bool("includeV4", true),
    v7: o.bool("includeV7", true),
    v5: o.bool("includeV5", true),
    parse: o.bool("includeParse", true),
    format: o.bool("includeFormat", true),
  };
  if (!FEATURES.some((f) => has[f])) fail("nothingSelected");
  if (has.format) has.parse = true;
  const c: Ctx = {
    lang,
    style,
    className: ident(lang, o.str("className", s.defaultClass ?? "UuidTools", false, null, 100) ?? "UuidTools", "className"),
    packageName: s.pkg ? qualified(lang, o.str("packageName", s.pkg.def, false, null, 200) ?? "", "packageName") : "",
    prefix,
    source: s.sources ? o.choice("source", s.sources.values as readonly string[], s.sources.def) : "",
    runtime: s.runtimes ? o.choice("runtime", ["node", "browser"] as const, "node") : "",
    has,
    n: (key) => fnName(lang, prefix, key),
  };
  c.n("v4");
  c.n("valid");
  return c;
}
