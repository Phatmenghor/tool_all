/* Exact string-literal escape and unescape rules for JSON, JavaScript, Java, Python, C, C++, C#, Kotlin, Go, PHP and Ruby. */
import { fail } from "./errors";
import {
  Out,
  badEscape,
  chars,
  checkUnicode,
  cpOf,
  hx,
  isLone,
  oct3,
  readHex,
  stripQuotes,
  uUnits,
  unescapeBackslash,
  unquote,
  type Handler,
} from "./escapes-base";
import { utf8 } from "./bytes";

export interface O {
  bool(name: string, def?: boolean): boolean;
  choice<T extends string>(name: string, choices: readonly T[], def: T): T;
  str(name: string, def?: string | null): string | null;
  int(name: string, def: number, lo?: number | null, hi?: number | null): number;
}
export interface Res {
  text: string;
  meta?: Record<string, unknown>;
}
export interface Lang {
  escape(s: string, o: O): Res;
  unescape(s: string, o: O): Res;
}

const q = (s: string, quote: string, on: boolean): string => (on ? `${quote}${s}${quote}` : s);
const finish = (out: Out): Res => {
  const text = out.done();
  return {
    text,
    meta: out.invalidUtf8 ? { warning: "some byte escapes are not valid UTF-8 and were kept as Latin-1 characters" } : undefined,
  };
};
const noLone = (lang: string, cp: number): void => {
  if (isLone(cp))
    fail(
      "LONE_SURROGATE",
      [
        "The text has a lone surrogate (U+{cp}), which {lang} cannot represent as valid text.",
        "អត្ថបទមាន lone surrogate (U+{cp}) ដែល {lang} មិនអាចតំណាងបាន។",
      ],
      { cp: hx(cp, 4), lang },
    );
};
const hexDigit = /[0-9a-fA-F]/;

// ---- JSON ---------------------------------------------------------------------------------------------------------------
const json: Lang = {
  escape(s, o) {
    const ascii = o.bool("ensureAscii");
    const slash = o.bool("escapeSlash");
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      if (ch === '"') out += '\\"';
      else if (ch === "\\") out += "\\\\";
      else if (ch === "/" && slash) out += "\\/";
      else if (cp < 0x20)
        out += ({ 8: "\\b", 9: "\\t", 10: "\\n", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp] ?? `\\u${hx(cp, 4)}`;
      else if (isLone(cp)) out += `\\u${hx(cp, 4)}`;
      else if (ascii && cp > 0x7e) out += uUnits(cp);
      else out += ch;
    }
    return { text: q(out, '"', o.bool("wrap", true)) };
  },
  unescape(s, o) {
    const strict = o.bool("strict", true);
    const body = unquote(s, ['"']);
    if (strict) {
      const raw = /[\u0000-\u001f]/.exec(body);
      if (raw) badEscape("JSON", JSON.stringify(raw[0]), raw.index, "raw control characters must be escaped");
      for (let i = 0; i < body.length; i++) {
        if (body[i] === "\\") i++;
        else if (body[i] === '"') badEscape("JSON", '"', i, "an unescaped quote");
      }
    }
    let lone = 0;
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const simple: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
      if (c in simple) out.text(simple[c]);
      else if (c === "u") {
        const r = hexDigit.test(str[i + 1] ?? "") ? readHex(str, i + 1, 4, 4) : null;
        if (!r) return badEscape("JSON", "\\u", i - 1, "needs 4 hex digits");
        if (r[0] >= 0xd800 && r[0] <= 0xdfff) lone++;
        out.text(String.fromCharCode(r[0]));
        return i + 5;
      } else if (strict) return badEscape("JSON", `\\${c}`, i - 1);
      else out.text(c);
      return i + 1;
    };
    const out = unescapeBackslash(body, h, "JSON");
    const text = out.done();
    // paired surrogate escapes combined into real characters; count only the unpaired ones
    const unpaired = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);
    return { text, meta: lone && unpaired ? { warning: "the result contains unpaired surrogates (ill-formed Unicode)" } : undefined };
  },
};

// ---- JavaScript ----------------------------------------------------------------------------------------------------------
const js: Lang = {
  escape(s, o) {
    const quote = o.choice("quote", ["single", "double", "template"], "single");
    const qc = quote === "single" ? "'" : quote === "double" ? '"' : "`";
    const ascii = o.bool("asciiOnly");
    const cpEsc = o.bool("codePointEscapes");
    const safe = o.bool("scriptSafe");
    const cs = chars(s);
    let out = "";
    cs.forEach((ch, i) => {
      const cp = cpOf(ch);
      const named = ({ 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === qc) out += `\\${qc}`;
      else if (quote === "template" && ch === "$" && cs[i + 1] === "{") out += "\\$";
      else if (named) out += named;
      else if (cp === 0) out += /[0-9]/.test(cs[i + 1] ?? "") ? "\\x00" : "\\0";
      else if (cp < 0x20 || cp === 0x7f) out += `\\x${hx(cp)}`;
      else if (cp === 0x2028 || cp === 0x2029) out += `\\u${hx(cp, 4)}`;
      else if (safe && (ch === "<" || ch === ">" || ch === "&")) out += `\\u${hx(cp, 4)}`;
      else if (ascii && cp > 0x7e) out += cp <= 0xff ? `\\x${hx(cp)}` : cp > 0xffff && cpEsc ? `\\u{${hx(cp, 1)}}` : uUnits(cp);
      else out += ch;
    });
    return { text: q(out, qc, o.bool("wrap", true)) };
  },
  unescape(s, o) {
    const strict = o.bool("strict", false);
    const body = unquote(s, ["'", '"', "`"]);
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v" };
      if (c in map) out.text(map[c]);
      else if (c === "0" && !/[0-9]/.test(str[i + 1] ?? "")) out.text("\0");
      else if (/[0-7]/.test(c)) {
        if (strict) return badEscape("JavaScript", `\\${c}`, i - 1, "legacy octal escapes are not allowed in strict mode");
        const m = /^(?:[0-3][0-7]{0,2}|[4-7][0-7]?)/.exec(str.slice(i))![0];
        out.text(String.fromCharCode(parseInt(m, 8)));
        return i + m.length;
      } else if (c === "x") {
        const r = readHex(str, i + 1, 2, 2);
        if (!r) return badEscape("JavaScript", "\\x", i - 1, "needs 2 hex digits");
        out.text(String.fromCharCode(r[0]));
        return i + 3;
      } else if (c === "u") {
        if (str[i + 1] === "{") {
          const end = str.indexOf("}", i + 2);
          const r = end > 0 ? readHex(str, i + 2, 1, 8) : null;
          if (!r || i + 2 + r[1] !== end) return badEscape("JavaScript", "\\u{", i - 1, "needs hex digits and a closing brace");
          checkUnicode("JavaScript", r[0], i - 1, str.slice(i - 1, end + 1));
          out.text(String.fromCodePoint(r[0]));
          return end + 1;
        }
        const r = readHex(str, i + 1, 4, 4);
        if (!r) return badEscape("JavaScript", "\\u", i - 1, "needs 4 hex digits");
        out.text(String.fromCharCode(r[0]));
        return i + 5;
      } else if (c === "\r") return str[i + 1] === "\n" ? i + 2 : i + 1;
      else if (c === "\n" || c === "\u2028" || c === "\u2029") return i + 1;
      else if (strict && (c === "8" || c === "9")) return badEscape("JavaScript", `\\${c}`, i - 1);
      else out.text(c);
      return i + 1;
    };
    return finish(unescapeBackslash(body, h, "JavaScript"));
  },
};

// ---- Java ----------------------------------------------------------------------------------------------------------------
function javaTextBlock(s: string, ascii: boolean): string {
  const lines = s.split("\n").map((line) => {
    let l = "";
    for (const ch of chars(line)) {
      const cp = cpOf(ch);
      if (ch === "\\") l += "\\\\";
      else if (ch === '"') l += '\\"';
      else if (cp === 13) l += "\\r";
      else if (cp === 9) l += "\\t";
      else if (cp < 0x20 || cp === 0x7f) l += `\\${oct3(cp)}`;
      else if (ascii && cp > 0x7e) l += uUnits(cp);
      else l += ch;
    }
    if (l.startsWith(" ")) l = `\\s${l.slice(1)}`;
    if (/ $/.test(l)) l = `${l.slice(0, -1)}\\s`;
    return l;
  });
  return `"""\n${lines.join("\n")}"""`;
}

function stripTextBlock(raw: string): string {
  const m = /^"""[ \t\f]*\r?\n([\s\S]*)"""$/.exec(raw.trim());
  if (!m) return raw;
  const lines = m[1].replace(/\r\n?/g, "\n").split("\n");
  const indentOf = (l: string) => l.length - l.replace(/^[ \t\f]+/, "").length;
  const sig = lines.filter((l, i) => l.trim() !== "" || i === lines.length - 1);
  const min = Math.min(...sig.map(indentOf));
  return lines.map((l) => (l.trim() === "" ? "" : l.slice(min)).replace(/[ \t\f]+$/, "")).join("\n");
}

const java: Lang = {
  escape(s, o) {
    const ascii = o.bool("asciiOnly");
    if (o.bool("textBlock")) return { text: javaTextBlock(s, ascii), meta: { style: "text block" } };
    const sq = o.bool("escapeSingleQuote");
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      const named = ({ 8: "\\b", 9: "\\t", 10: "\\n", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === '"') out += '\\"';
      else if (ch === "'" && sq) out += "\\'";
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\${oct3(cp)}`;
      else if (ascii && cp > 0x7e) out += uUnits(cp);
      else out += ch;
    }
    return { text: q(out, '"', o.bool("wrap", true)) };
  },
  unescape(s) {
    const t = s.trim();
    const body = t.startsWith('"""') ? stripTextBlock(t) : stripQuotes(t, '"');
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const map: Record<string, string> = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", s: " ", '"': '"', "'": "'", "\\": "\\" };
      if (c in map) out.text(map[c]);
      else if (/[0-7]/.test(c)) {
        const m = /^(?:[0-3][0-7]{0,2}|[4-7][0-7]?)/.exec(str.slice(i))![0];
        out.text(String.fromCharCode(parseInt(m, 8)));
        return i + m.length;
      } else if (c === "u") {
        let j = i;
        while (str[j] === "u") j++;
        const r = readHex(str, j, 4, 4);
        if (!r) return badEscape("Java", "\\u", i - 1, "needs 4 hex digits");
        out.text(String.fromCharCode(r[0]));
        return j + 4;
      } else if (c === "\n") return i + 1;
      else if (c === "\r") return str[i + 1] === "\n" ? i + 2 : i + 1;
      else return badEscape("Java", `\\${c}`, i - 1, "not a Java escape");
      return i + 1;
    };
    return finish(unescapeBackslash(body, h, "Java"));
  },
};

// ---- Python --------------------------------------------------------------------------------------------------------------
const NONPRINT = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;
const python: Lang = {
  escape(s, o) {
    const ascii = o.bool("asciiOnly");
    let quote = o.choice("quote", ["auto", "single", "double"], "auto");
    if (quote === "auto") quote = s.includes("'") && !s.includes('"') ? "double" : "single";
    const qc = quote === "single" ? "'" : '"';
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      const named = ({ 9: "\\t", 10: "\\n", 13: "\\r" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === qc) out += `\\${qc}`;
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\x${hx(cp)}`;
      else if (cp > 0x7f && (ascii || NONPRINT.test(ch) || isLone(cp)) && ch !== " ")
        out += cp <= 0xff ? `\\x${hx(cp)}` : cp <= 0xffff ? `\\u${hx(cp, 4)}` : `\\U${hx(cp, 8)}`;
      else out += ch;
    }
    return { text: q(out, qc, o.bool("wrap", true)), meta: { quote } };
  },
  unescape(s) {
    const t = s.trim().replace(/^[uU](?=['"])/, "");
    const tri = /^('''|""")([\s\S]*)\1$/.exec(t);
    const stripped = tri ? tri[2] : unquote(t, ["'", '"']);
    let unknown = 0;
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const map: Record<string, string> = {
        "\\": "\\",
        "'": "'",
        '"': '"',
        a: "\x07",
        b: "\b",
        f: "\f",
        n: "\n",
        r: "\r",
        t: "\t",
        v: "\v",
      };
      if (c in map) out.text(map[c]);
      else if (c === "\n") return i + 1;
      else if (c === "\r") return str[i + 1] === "\n" ? i + 2 : i + 1;
      else if (/[0-7]/.test(c)) {
        const m = /^[0-7]{1,3}/.exec(str.slice(i))![0];
        out.text(String.fromCharCode(parseInt(m, 8)));
        return i + m.length;
      } else if (c === "x" || c === "u" || c === "U") {
        const n = c === "x" ? 2 : c === "u" ? 4 : 8;
        const r = readHex(str, i + 1, n, n);
        if (!r) return badEscape("Python", `\\${c}`, i - 1, `needs ${n} hex digits`);
        checkUnicode("Python", r[0], i - 1, `\\${c}`);
        out.text(String.fromCodePoint(r[0]));
        return i + 1 + n;
      } else if (c === "N")
        return badEscape("Python", "\\N{...}", i - 1, "named characters need the Unicode name database, which is not bundled; use \\uXXXX");
      else {
        unknown++;
        out.text(`\\${c}`);
      }
      return i + 1;
    };
    const out = unescapeBackslash(stripped, h, "Python");
    const r = finish(out);
    if (unknown) r.meta = { ...r.meta, warning: `${unknown} unknown escape(s) kept with their backslash, like Python does (deprecated)` };
    return r;
  },
};

// ---- C and C++ -----------------------------------------------------------------------------------------------------------
function cEscape(s: string, o: O, cpp: boolean): Res {
  const nonAscii = o.choice("nonAscii", ["utf8-octal", "ucn", "keep"], "utf8-octal");
  const hexStyle = o.bool("hexEscapes");
  const trigraph = o.bool("trigraphSafe", true);
  const wrap = o.bool("wrap", true);
  if (cpp && o.bool("rawString")) return cppRaw(s, o);
  const cs = chars(s);
  const pieces: { t: string; hexEsc?: boolean }[] = [];
  const push = (t: string, hexEsc = false) => pieces.push({ t, hexEsc });
  cs.forEach((ch, i) => {
    const cp = cpOf(ch);
    const named = ({ 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp];
    if (ch === "\\") push("\\\\");
    else if (ch === '"') push('\\"');
    else if (named) push(named);
    else if (ch === "?" && trigraph && cs[i - 1] === "?" && /[=/'()!<>-]/.test(cs[i + 1] ?? "")) push("\\?");
    else if (cp < 0x20 || cp === 0x7f) push(hexStyle ? `\\x${hx(cp)}` : `\\${oct3(cp)}`, hexStyle);
    else if (cp > 0x7f) {
      noLone("C", cp);
      if (nonAscii === "keep") push(ch);
      else if (nonAscii === "ucn") push(cp <= 0xffff ? `\\u${hx(cp, 4)}` : `\\U${hx(cp, 8)}`);
      else for (const b of utf8(ch)) push(hexStyle ? `\\x${hx(b)}` : `\\${oct3(b)}`, hexStyle);
    } else push(ch);
  });
  let out = "";
  let splits = 0;
  pieces.forEach((p, i) => {
    out += p.t;
    const next = pieces[i + 1];
    if (p.hexEsc && next && /^[0-9a-fA-F]/.test(next.t)) {
      if (wrap) {
        out += '" "';
        splits++;
      } else {
        // without literal quotes a split is impossible: rewrite this escape as 3-digit octal
        const v = parseInt(p.t.slice(2), 16);
        out = out.slice(0, out.length - p.t.length) + `\\${oct3(v)}`;
      }
    }
  });
  return { text: wrap ? `"${out}"` : out, meta: splits ? { literalSplits: splits } : undefined };
}

function cppRaw(s: string, o: O): Res {
  const want = o.str("rawDelimiter", "") ?? "";
  if (!/^[A-Za-z0-9_]{0,16}$/.test(want))
    fail("BAD_DELIM", [
      "The raw string delimiter must be up to 16 letters, digits or underscores.",
      "delimiter ខ្សែ raw ត្រូវមានអក្សរ លេខ ឬ _ ដល់ 16។",
    ]);
  let d = want;
  for (let n = 0; s.includes(`)${d}"`) && n < 1000; n++) d = `${want}${n}`.slice(0, 16);
  if (s.includes(`)${d}"`))
    fail("NO_DELIM", ["No raw string delimiter fits this text; use a normal literal.", "រកមិនឃើញ delimiter សម្រាប់អត្ថបទនេះទេ។"]);
  return { text: `R"${d}(${s})${d}"`, meta: { delimiter: d } };
}

function cUnescape(s: string, cpp: boolean): Res {
  const t = s.trim();
  const rawM = cpp ? /^(?:u8|u|U|L)?R"([A-Za-z0-9_]{0,16})\(([\s\S]*)\)\1"$/.exec(t) : null;
  if (rawM) return { text: rawM[2], meta: { style: "raw string" } };
  const lits = /^(?:\s*"(?:[^"\\]|\\[\s\S])*"\s*)+$/.test(t) ? [...t.matchAll(/"((?:[^"\\]|\\[\s\S])*)"/g)].map((m) => m[1]) : null;
  const body = lits ? lits.join("") : t;
  const h: Handler = (str, i, out) => {
    const c = str[i];
    const map: Record<string, string> = {
      "\\": "\\",
      '"': '"',
      "'": "'",
      "?": "?",
      a: "\x07",
      b: "\b",
      f: "\f",
      n: "\n",
      r: "\r",
      t: "\t",
      v: "\v",
      e: "\x1b",
    };
    if (c in map) out.text(map[c]);
    else if (/[0-7]/.test(c)) {
      const m = /^[0-7]{1,3}/.exec(str.slice(i))![0];
      const v = parseInt(m, 8);
      if (v > 255) return badEscape(cpp ? "C++" : "C", `\\${m}`, i - 1, "octal value above 255");
      out.byte(v);
      return i + m.length;
    } else if (c === "x") {
      if (cpp && str[i + 1] === "{") {
        const end = str.indexOf("}", i);
        const r = end > 0 ? readHex(str, i + 2, 1, 8) : null;
        if (!r) return badEscape("C++", "\\x{", i - 1);
        if (r[0] > 255) out.cp(r[0]);
        else out.byte(r[0]);
        return end + 1;
      }
      const m = /^[0-9a-fA-F]+/.exec(str.slice(i + 1));
      if (!m) return badEscape(cpp ? "C++" : "C", "\\x", i - 1, "needs hex digits");
      const v = parseInt(m[0], 16);
      if (v > 255) return badEscape(cpp ? "C++" : "C", `\\x${m[0]}`, i - 1, "hex value above 255");
      out.byte(v);
      return i + 1 + m[0].length;
    } else if (c === "u" || c === "U") {
      const braces = cpp && c === "u" && str[i + 1] === "{";
      if (braces) {
        const end = str.indexOf("}", i);
        const r = end > 0 ? readHex(str, i + 2, 1, 8) : null;
        if (!r) return badEscape("C++", "\\u{", i - 1);
        checkUnicode("C++", r[0], i - 1, "\\u{...}");
        out.cp(r[0]);
        return end + 1;
      }
      const n = c === "u" ? 4 : 8;
      const r = readHex(str, i + 1, n, n);
      if (!r) return badEscape(cpp ? "C++" : "C", `\\${c}`, i - 1, `needs ${n} hex digits`);
      checkUnicode("C", r[0], i - 1, `\\${c}`);
      if (isLone(r[0])) return badEscape("C", `\\${c}${hx(r[0], n)}`, i - 1, "surrogates are not valid universal character names");
      out.cp(r[0]);
      return i + 1 + n;
    } else if (c === "\n") return i + 1;
    else return badEscape(cpp ? "C++" : "C", `\\${c}`, i - 1);
    return i + 1;
  };
  return finish(unescapeBackslash(body, h, cpp ? "C++" : "C"));
}
const c: Lang = { escape: (s, o) => cEscape(s, o, false), unescape: (s) => cUnescape(s, false) };
const cpp: Lang = { escape: (s, o) => cEscape(s, o, true), unescape: (s) => cUnescape(s, true) };

// ---- C# -------------------------------------------------------------------------------------------------------------------
const csharp: Lang = {
  escape(s, o) {
    const verbatim = o.bool("verbatim");
    const interp = o.bool("interpolated");
    const ascii = o.bool("asciiOnly");
    const wrap = o.bool("wrap", true);
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      if (verbatim) out += ch === '"' ? '""' : interp && (ch === "{" || ch === "}") ? ch + ch : ch;
      else {
        const named = ({ 0: "\\0", 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" } as Record<number, string>)[
          cp
        ];
        if (ch === "\\") out += "\\\\";
        else if (ch === '"') out += '\\"';
        else if (named) out += named;
        else if (cp < 0x20 || cp === 0x7f) out += `\\u${hx(cp, 4)}`;
        else if (interp && (ch === "{" || ch === "}")) out += ch + ch;
        else if (cp === 0x2028 || cp === 0x2029 || cp === 0x85) out += `\\u${hx(cp, 4)}`;
        else if (ascii && cp > 0x7e) out += cp > 0xffff ? `\\U${hx(cp, 8)}` : `\\u${hx(cp, 4)}`;
        else out += ch;
      }
    }
    const prefix = `${interp ? "$" : ""}${verbatim ? "@" : ""}`;
    return {
      text: wrap ? `${prefix}"${out}"` : out,
      meta: interp ? { note: "interpolated: { and } are doubled; remove the $ prefix if you do not want interpolation" } : undefined,
    };
  },
  unescape(s, o) {
    const t = s.trim();
    const m = /^(\$@|@\$|\$|@)?"([\s\S]*)"$/.exec(t);
    const prefix = m?.[1] ?? "";
    const body = m ? m[2] : t;
    const verbatim = prefix.includes("@") || o.bool("verbatim");
    const interp = prefix.includes("$") || o.bool("interpolated");
    if (verbatim) {
      let r = body.replace(/""/g, '"');
      if (interp) r = r.replace(/\{\{/g, "{").replace(/\}\}/g, "}");
      return { text: r };
    }
    const h: Handler = (str, i, out) => {
      const ch = str[i];
      const map: Record<string, string> = {
        "'": "'",
        '"': '"',
        "\\": "\\",
        0: "\0",
        a: "\x07",
        b: "\b",
        f: "\f",
        n: "\n",
        r: "\r",
        t: "\t",
        v: "\v",
        e: "\x1b",
      };
      if (ch in map) out.text(map[ch]);
      else if (ch === "u" || ch === "U") {
        const n = ch === "u" ? 4 : 8;
        const r = readHex(str, i + 1, n, n);
        if (!r) return badEscape("C#", `\\${ch}`, i - 1, `needs ${n} hex digits`);
        checkUnicode("C#", r[0], i - 1, `\\${ch}`);
        out.text(String.fromCodePoint(r[0]));
        return i + 1 + n;
      } else if (ch === "x") {
        const r = readHex(str, i + 1, 1, 4);
        if (!r) return badEscape("C#", "\\x", i - 1, "needs 1 to 4 hex digits");
        out.text(String.fromCharCode(r[0]));
        return i + 1 + r[1];
      } else return badEscape("C#", `\\${ch}`, i - 1);
      return i + 1;
    };
    let text = finish(unescapeBackslash(body, h, "C#")).text;
    if (interp) text = text.replace(/\{\{/g, "{").replace(/\}\}/g, "}");
    return { text };
  },
};

// ---- Kotlin ---------------------------------------------------------------------------------------------------------------
const kotlin: Lang = {
  escape(s, o) {
    const ascii = o.bool("asciiOnly");
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      const named = ({ 8: "\\b", 9: "\\t", 10: "\\n", 13: "\\r" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === '"') out += '\\"';
      else if (ch === "'" && o.bool("escapeSingleQuote")) out += "\\'";
      else if (ch === "$") out += "\\$";
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\u${hx(cp, 4)}`;
      else if (ascii && cp > 0x7e) out += uUnits(cp);
      else out += ch;
    }
    return { text: q(out, '"', o.bool("wrap", true)) };
  },
  unescape(s) {
    const body = stripQuotes(s.trim(), '"');
    const h: Handler = (str, i, out) => {
      const ch = str[i];
      const map: Record<string, string> = { t: "\t", b: "\b", n: "\n", r: "\r", "'": "'", '"': '"', "\\": "\\", $: "$" };
      if (ch in map) out.text(map[ch]);
      else if (ch === "u") {
        const r = readHex(str, i + 1, 4, 4);
        if (!r) return badEscape("Kotlin", "\\u", i - 1, "needs 4 hex digits");
        out.text(String.fromCharCode(r[0]));
        return i + 5;
      } else return badEscape("Kotlin", `\\${ch}`, i - 1);
      return i + 1;
    };
    return finish(unescapeBackslash(body, h, "Kotlin"));
  },
};

// ---- Go -------------------------------------------------------------------------------------------------------------------
function goRaw(s: string): string {
  const seg: string[] = [];
  let cur = "";
  const flush = () => {
    if (cur) seg.push(`\`${cur}\``);
    cur = "";
  };
  for (const ch of chars(s)) {
    const cp = cpOf(ch);
    if (ch === "`" || cp === 13 || cp === 0 || cp === 0xfeff) {
      flush();
      seg.push(ch === "`" ? '"`"' : cp === 13 ? '"\\r"' : cp === 0 ? '"\\x00"' : '"\\ufeff"');
    } else cur += ch;
  }
  flush();
  return seg.length ? seg.join(" + ") : "``";
}

const go: Lang = {
  escape(s, o) {
    if (o.bool("rawString")) {
      for (const ch of chars(s)) noLone("Go", cpOf(ch));
      return { text: goRaw(s), meta: { style: "raw string" } };
    }
    const ascii = o.bool("asciiOnly");
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      noLone("Go", cp);
      const named = ({ 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === '"') out += '\\"';
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\x${hx(cp)}`;
      else if (ascii && cp > 0x7e) out += cp <= 0xffff ? `\\u${hx(cp, 4)}` : `\\U${hx(cp, 8)}`;
      else if (cp === 0xfeff) out += "\\ufeff";
      else out += ch;
    }
    return { text: q(out, '"', o.bool("wrap", true)) };
  },
  unescape(s) {
    const t = s.trim();
    if (t.length >= 2 && t[0] === "`" && t[t.length - 1] === "`" && !t.slice(1, -1).includes("`"))
      return { text: t.slice(1, -1).replace(/\r/g, "") };
    if (/^(`[^`]*`|"(?:[^"\\]|\\.)*")(\s*\+\s*(`[^`]*`|"(?:[^"\\]|\\.)*"))+$/s.test(t)) {
      const parts = [...t.matchAll(/`([^`]*)`|"((?:[^"\\]|\\.)*)"/gs)].map((m) =>
        m[1] !== undefined ? m[1].replace(/\r/g, "") : cUnescapeGo(m[2]).text,
      );
      return { text: parts.join("") };
    }
    return cUnescapeGo(stripQuotes(t, '"'));
  },
};
function cUnescapeGo(body: string): Res {
  const h: Handler = (str, i, out) => {
    const ch = str[i];
    const map: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", '"': '"' };
    if (ch in map) out.text(map[ch]);
    else if (/[0-7]/.test(ch)) {
      const m = /^[0-7]{3}/.exec(str.slice(i));
      if (!m) return badEscape("Go", `\\${ch}`, i - 1, "octal escapes need exactly 3 digits");
      if (parseInt(m[0], 8) > 255) return badEscape("Go", `\\${m[0]}`, i - 1, "octal value above 255");
      out.byte(parseInt(m[0], 8));
      return i + 3;
    } else if (ch === "x") {
      const r = readHex(str, i + 1, 2, 2);
      if (!r) return badEscape("Go", "\\x", i - 1, "needs 2 hex digits");
      out.byte(r[0]);
      return i + 3;
    } else if (ch === "u" || ch === "U") {
      const n = ch === "u" ? 4 : 8;
      const r = readHex(str, i + 1, n, n);
      if (!r) return badEscape("Go", `\\${ch}`, i - 1, `needs ${n} hex digits`);
      if (r[0] > 0x10ffff || isLone(r[0])) return badEscape("Go", `\\${ch}${hx(r[0], n)}`, i - 1, "not a valid Unicode scalar value");
      out.cp(r[0]);
      return i + 1 + n;
    } else return badEscape("Go", `\\${ch}`, i - 1);
    return i + 1;
  };
  return finish(unescapeBackslash(body, h, "Go"));
}

// ---- PHP ------------------------------------------------------------------------------------------------------------------
const php: Lang = {
  escape(s, o) {
    const style = o.choice("quote", ["single", "double"], "double");
    const wrap = o.bool("wrap", true);
    if (style === "single") return { text: q(s.replace(/[\\']/g, "\\$&"), "'", wrap) };
    const ascii = o.bool("asciiOnly");
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      noLone("PHP", cp);
      const named = ({ 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\e" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === '"') out += '\\"';
      else if (ch === "$") out += "\\$";
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\${oct3(cp)}`;
      else if (ascii && cp > 0x7e) out += `\\u{${hx(cp, 1)}}`;
      else out += ch;
    }
    return { text: q(out, '"', wrap) };
  },
  unescape(s, o) {
    const t = s.trim();
    const single = t.length >= 2 && t[0] === "'" && t[t.length - 1] === "'";
    if (single || o.choice("quote", ["single", "double"], "double") === "single") {
      const body = single ? t.slice(1, -1) : s;
      return { text: body.replace(/\\([\\'])/g, "$1") };
    }
    const h: Handler = (str, i, out) => {
      const ch = str[i];
      const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", v: "\v", e: "\x1b", f: "\f", "\\": "\\", $: "$", '"': '"' };
      if (ch in map) out.text(map[ch]);
      else if (/[0-7]/.test(ch)) {
        const m = /^[0-7]{1,3}/.exec(str.slice(i))![0];
        out.byte(parseInt(m, 8) & 255);
        return i + m.length;
      } else if (ch === "x" && hexDigit.test(str[i + 1] ?? "")) {
        const r = readHex(str, i + 1, 1, 2)!;
        out.byte(r[0]);
        return i + 1 + r[1];
      } else if (ch === "u" && str[i + 1] === "{") {
        const end = str.indexOf("}", i);
        const r = end > 0 ? readHex(str, i + 2, 1, 8) : null;
        if (!r || i + 2 + r[1] !== end) return badEscape("PHP", "\\u{", i - 1, "needs hex digits and a closing brace");
        checkUnicode("PHP", r[0], i - 1, "\\u{...}");
        out.cp(r[0]);
        return end + 1;
      } else out.text(`\\${ch}`);
      return i + 1;
    };
    return finish(unescapeBackslash(t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"' ? stripQuotes(t, '"') : s, h, "PHP"));
  },
};

// ---- Ruby -----------------------------------------------------------------------------------------------------------------
const ruby: Lang = {
  escape(s, o) {
    const style = o.choice("quote", ["single", "double"], "double");
    const wrap = o.bool("wrap", true);
    if (style === "single") return { text: q(s.replace(/[\\']/g, "\\$&"), "'", wrap) };
    const ascii = o.bool("asciiOnly");
    const cs = chars(s);
    let out = "";
    cs.forEach((ch, i) => {
      const cp = cpOf(ch);
      const named = ({ 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\e" } as Record<number, string>)[cp];
      if (ch === "\\") out += "\\\\";
      else if (ch === '"') out += '\\"';
      else if (ch === "#" && /[{$@]/.test(cs[i + 1] ?? "")) out += "\\#";
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f) out += `\\x${hx(cp)}`;
      else if (ascii && cp > 0x7e) out += `\\u{${hx(cp, 1)}}`;
      else out += ch;
    });
    return { text: q(out, '"', wrap) };
  },
  unescape(s, o) {
    const t = s.trim();
    const single = t.length >= 2 && t[0] === "'" && t[t.length - 1] === "'";
    if (single || o.choice("quote", ["single", "double"], "double") === "single")
      return { text: (single ? t.slice(1, -1) : s).replace(/\\([\\'])/g, "$1") };
    const h: Handler = (str, i, out) => {
      const ch = str[i];
      const map: Record<string, string> = {
        a: "\x07",
        b: "\b",
        t: "\t",
        n: "\n",
        v: "\v",
        f: "\f",
        r: "\r",
        e: "\x1b",
        s: " ",
        "\\": "\\",
        '"': '"',
        "#": "#",
        "'": "'",
      };
      if (ch in map) out.text(map[ch]);
      else if (/[0-7]/.test(ch)) {
        const m = /^[0-7]{1,3}/.exec(str.slice(i))![0];
        out.byte(parseInt(m, 8) & 255);
        return i + m.length;
      } else if (ch === "x") {
        const r = readHex(str, i + 1, 1, 2);
        if (!r) return badEscape("Ruby", "\\x", i - 1, "needs 1 or 2 hex digits");
        out.byte(r[0]);
        return i + 1 + r[1];
      } else if (ch === "u") {
        if (str[i + 1] === "{") {
          const end = str.indexOf("}", i);
          if (end < 0) return badEscape("Ruby", "\\u{", i - 1, "missing closing brace");
          for (const part of str
            .slice(i + 2, end)
            .trim()
            .split(/\s+/)) {
            const r = readHex(part, 0, 1, 8);
            if (!r || r[1] !== part.length) return badEscape("Ruby", "\\u{", i - 1, "bad hex digits");
            checkUnicode("Ruby", r[0], i - 1, "\\u{...}");
            out.cp(r[0]);
          }
          return end + 1;
        }
        const r = readHex(str, i + 1, 4, 4);
        if (!r) return badEscape("Ruby", "\\u", i - 1, "needs 4 hex digits");
        out.cp(r[0]);
        return i + 5;
      } else if (ch === "\n") return i + 1;
      else if (ch === "c" || ch === "C" || ch === "M") return badEscape("Ruby", `\\${ch}`, i - 1, "control/meta escapes are not supported");
      else out.text(ch);
      return i + 1;
    };
    return finish(unescapeBackslash(t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"' ? stripQuotes(t, '"') : s, h, "Ruby"));
  },
};

export const LANGS = { json, js, java, python, c, cpp, csharp, kotlin, go, php, ruby } as const;
