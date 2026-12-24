/* Escape rules for SQL, CSV, YAML, regular expressions, shell and PowerShell arguments, CSS and Markdown. */
import { fail } from "./errors";
import { Out, badEscape, chars, cpOf, hx, isLone, oct3, readHex, unescapeBackslash, unquote, type Handler } from "./escapes-base";
import { utf8 } from "./bytes";
import type { Lang } from "./escapes-lang";

const NUL_ERR = (what: string): never =>
  fail("NUL_CHAR", ["The text contains a NUL character, which {what} cannot carry.", "អត្ថបទមានតួអក្សរ NUL ដែល {what} មិនអាចផ្ទុកបាន។"], {
    what,
  });

// ---- SQL ------------------------------------------------------------------------------------------------------------------
const SQL_NOTE = "escaping is not a substitute for parameterised queries: use bind parameters wherever the driver allows";
const SQL_DIALECTS = ["standard", "mysql", "postgresql", "sqlserver"] as const;

function likeEscape(s: string, dialect: string): string {
  return dialect === "sqlserver" ? s.replace(/[%_[]/g, "[$&]") : s.replace(/[\\%_]/g, "\\$&");
}

const sql: Lang = {
  escape(s, o) {
    const dialect = o.choice("dialect", SQL_DIALECTS, "standard");
    const like = o.bool("likePattern");
    const ascii = o.bool("asciiOnly");
    if (s.includes("\0")) NUL_ERR("a portable SQL literal (use a bind parameter or CHAR(0) instead)");
    let out = "";
    for (const ch of chars(like ? likeEscape(s, dialect) : s)) {
      const cp = cpOf(ch);
      if (ch === "'") out += "''";
      else if (dialect === "mysql") {
        if (ch === "\\") out += "\\\\";
        else if (cp === 10) out += "\\n";
        else if (cp === 13) out += "\\r";
        else if (cp === 0x1a) out += "\\Z";
        else out += ch;
      } else if (dialect === "postgresql") {
        const named = ({ 8: "\\b", 9: "\\t", 10: "\\n", 12: "\\f", 13: "\\r" } as Record<number, string>)[cp];
        if (ch === "\\") out += "\\\\";
        else if (named) out += named;
        else if (cp < 0x20 || cp === 0x7f) out += `\\x${hx(cp)}`;
        else if (ascii && cp > 0x7e) out += cp > 0xffff ? `\\U${hx(cp, 8)}` : `\\u${hx(cp, 4)}`;
        else out += ch;
      } else out += ch;
    }
    const prefix = dialect === "postgresql" ? "E" : dialect === "sqlserver" && /[^\u0000-\u007f]/.test(s) ? "N" : "";
    return {
      text: o.bool("wrap", true) ? `${prefix}'${out}'` : out,
      meta: {
        note: SQL_NOTE,
        ...(like
          ? {
              likeNote:
                dialect === "sqlserver" ? "wildcards are bracketed" : "append ESCAPE '\\' to the LIKE (not needed in MySQL or PostgreSQL)",
            }
          : {}),
      },
    };
  },
  unescape(s, o) {
    const dialect = o.choice("dialect", SQL_DIALECTS, "standard");
    const m = /^(?:[EeNn])?'([\s\S]*)'$/.exec(s.trim());
    const body = m ? m[1] : s;
    const bs = dialect === "mysql" || dialect === "postgresql";
    for (let i = 0; i < body.length; i++) {
      if (bs && body[i] === "\\") i++;
      else if (body[i] === "'") {
        if (body[i + 1] === "'") i++;
        else badEscape("SQL", "'", i, "an unescaped single quote would end the literal early");
      }
    }
    if (!bs) return { text: body.replace(/''/g, "'") };
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const my: Record<string, string> = { 0: "\0", "'": "'", '"': '"', b: "\b", n: "\n", r: "\r", t: "\t", Z: "\x1a", "\\": "\\" };
      const pg: Record<string, string> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", "\\": "\\", "'": "'", '"': '"' };
      if (dialect === "mysql") out.text(c === "%" || c === "_" ? `\\${c}` : (my[c] ?? c));
      else if (c in pg) out.text(pg[c]);
      else if (/[0-7]/.test(c)) {
        const mm = /^[0-7]{1,3}/.exec(str.slice(i))![0];
        out.byte(parseInt(mm, 8) & 255);
        return i + mm.length;
      } else if (c === "x" && /[0-9a-fA-F]/.test(str[i + 1] ?? "")) {
        const r = readHex(str, i + 1, 1, 2)!;
        out.byte(r[0]);
        return i + 1 + r[1];
      } else if (c === "u" || c === "U") {
        const n = c === "u" ? 4 : 8;
        const r = readHex(str, i + 1, n, n);
        if (!r || r[0] > 0x10ffff) return badEscape("PostgreSQL", `\\${c}`, i - 1, `needs ${n} hex digits`);
        out.cp(r[0]);
        return i + 1 + n;
      } else out.text(c);
      return i + 1;
    };
    return { text: unescapeBackslash(body.replace(/''/g, "'"), h, "SQL").done() };
  },
};

// ---- CSV ------------------------------------------------------------------------------------------------------------------
const SEPS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const tsvUnesc = (f: string): string => f.replace(/\\([\\tnr])/g, (_, c: string) => ({ "\\": "\\", t: "\t", n: "\n", r: "\r" })[c]!);
const tsvEsc = (f: string): string => f.replace(/[\\\t\n\r]/g, (c) => ({ "\\": "\\\\", "\t": "\\t", "\n": "\\n", "\r": "\\r" })[c]!);
const NUMERIC = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** RFC 4180 parser: quoted fields with doubled quotes, any line ending, strict or lenient about stray quotes. */
export function csvParse(text: string, delim: string, strict: boolean): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  const n = text.length;
  let i = 0;
  const bad = (why: string): never =>
    fail("BAD_CSV", ["Invalid CSV near position {pos}: {why}.", "CSV មិនត្រឹមត្រូវជិតទីតាំង {pos}៖ {why}។"], { pos: i + 1, why });
  const stop = (c: string) => c === delim || c === "\n" || c === "\r";
  while (i < n) {
    let field = "";
    if (text[i] === '"') {
      i++;
      for (;;) {
        if (i >= n) bad("a quoted field is never closed");
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += text[i++];
      }
      if (i < n && !stop(text[i])) {
        if (strict) bad("characters follow a closing quote");
        while (i < n && !stop(text[i])) field += text[i++];
      }
    } else {
      const start = i;
      while (i < n && !stop(text[i])) {
        if (text[i] === '"' && strict) bad("a quote inside an unquoted field");
        i++;
      }
      field = text.slice(start, i);
    }
    row.push(field);
    if (i >= n) {
      rows.push(row);
      row = [];
      break;
    }
    if (text[i] === delim) {
      i++;
      if (i >= n) {
        row.push("");
        rows.push(row);
        row = [];
      }
      continue;
    }
    i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
    rows.push(row);
    row = [];
    if (rows.length > 200_000) bad("more than 200000 records");
  }
  return rows;
}

const csv: Lang = {
  escape(s, o) {
    const delim = SEPS[o.choice("delimiter", ["comma", "semicolon", "tab", "pipe"], "comma")];
    const inSep = SEPS[o.choice("inputSeparator", ["tab", "comma", "semicolon", "pipe"], "tab")];
    const eol = o.choice("lineEnding", ["crlf", "lf"], "crlf") === "crlf" ? "\r\n" : "\n";
    const quoting = o.choice("quoting", ["minimal", "all", "nonnumeric"], "minimal");
    const guard = o.bool("formulaGuard");
    const lines = s.replace(/\r\n?/g, "\n").split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    let guarded = 0;
    let fields = 0;
    const out = lines.map((line) => {
      const parts = line.split(inSep).map(tsvUnesc);
      fields += parts.length;
      return parts
        .map((f0) => {
          let f = f0;
          if (guard && /^[=+\-@\t\r]/.test(f) && !NUMERIC.test(f)) {
            f = `'${f}`;
            guarded++;
          }
          const must = f.includes(delim) || /["\r\n]/.test(f) || /^\s|\s$/.test(f) || (parts.length === 1 && f === "");
          return quoting === "all" || must || (quoting === "nonnumeric" && !NUMERIC.test(f)) ? `"${f.replace(/"/g, '""')}"` : f;
        })
        .join(delim);
    });
    return { text: out.join(eol) + eol, meta: { records: lines.length, fields, ...(guard ? { guardedCells: guarded } : {}) } };
  },
  unescape(s, o) {
    const delim = SEPS[o.choice("delimiter", ["comma", "semicolon", "tab", "pipe"], "comma")];
    const rows = csvParse(s.replace(/^\uFEFF/, ""), delim, o.bool("strict", true));
    return {
      text: rows.map((r) => r.map(tsvEsc).join("\t")).join("\n"),
      meta: {
        records: rows.length,
        fields: rows.reduce((n, r) => n + r.length, 0),
        note: "tab, newline and backslash inside a field are written as \\t \\n \\\\",
      },
    };
  },
};

// ---- YAML -----------------------------------------------------------------------------------------------------------------
const isPrintable = (cp: number): boolean =>
  cp === 9 ||
  cp === 10 ||
  cp === 13 ||
  (cp >= 0x20 && cp <= 0x7e) ||
  cp === 0x85 ||
  (cp >= 0xa0 && cp <= 0xd7ff) ||
  (cp >= 0xe000 && cp <= 0xfffd) ||
  (cp >= 0x10000 && cp <= 0x10ffff);
const YAML_RESERVED = /^(?:~|null|true|false|yes|no|y|n|on|off|=|<<|\.inf|-\.inf|\+\.inf|\.nan)$/i;
const YAML_NUMLIKE =
  /^[-+]?(?:\.\d+|\d[\d_]*(?:\.[\d_]*)?)(?:[eE][-+]?\d+)?$|^[-+]?0(?:x[0-9a-fA-F_]+|o[0-7_]+|b[01_]+)$|^[-+]?\d+(?::[0-5]?\d)+(?:\.\d*)?$|^\d{4}-\d{1,2}-\d{1,2}/i;

function yamlPlainSafe(s: string): boolean {
  if (!s || s !== s.trim() || /[\n\r\t]/.test(s)) return false;
  if (chars(s).some((c) => !isPrintable(cpOf(c)) || c === "\u0085")) return false;
  if (/^[-?:,[\]{}#&*!|>'"%@`]/.test(s) || /[,[\]{}]|: | #|:$|^\.\.\.|^---/.test(s)) return false;
  return !YAML_RESERVED.test(s) && !YAML_NUMLIKE.test(s);
}

function yamlDouble(s: string): string {
  let out = "";
  for (const ch of chars(s)) {
    const cp = cpOf(ch);
    if (isLone(cp))
      fail("LONE_SURROGATE", ["YAML cannot represent the lone surrogate U+{cp}.", "YAML មិនអាចតំណាង lone surrogate U+{cp} បានទេ។"], {
        cp: hx(cp, 4),
      });
    const named = (
      {
        0: "\\0",
        7: "\\a",
        8: "\\b",
        9: "\\t",
        10: "\\n",
        11: "\\v",
        12: "\\f",
        13: "\\r",
        27: "\\e",
        0x85: "\\N",
        0xa0: "\\_",
        0x2028: "\\L",
        0x2029: "\\P",
      } as Record<number, string>
    )[cp];
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (named) out += named;
    else if (!isPrintable(cp)) out += cp <= 0xff ? `\\x${hx(cp)}` : cp <= 0xffff ? `\\u${hx(cp, 4)}` : `\\U${hx(cp, 8)}`;
    else out += ch;
  }
  return `"${out}"`;
}

function yamlLiteral(s: string): string | null {
  const ok = chars(s).every((c) => c === "\n" || (cpOf(c) !== 13 && isPrintable(cpOf(c)) && c !== "\u0085"));
  if (!ok || /^[ \t]/.test(s.split("\n")[0]) || s.trim() === "") return null;
  const tail = /\n*$/.exec(s)![0].length;
  const body = tail ? s.slice(0, s.length - tail) : s;
  const lines = body.split("\n").map((l) => (l ? `  ${l}` : ""));
  return `|${tail === 0 ? "-" : tail === 1 ? "" : "+"}\n${lines.join("\n")}${tail > 1 ? "\n".repeat(tail) : ""}`;
}

const yaml: Lang = {
  escape(s, o) {
    const style = o.choice("style", ["auto", "plain", "single", "double", "literal"], "auto");
    const hasCtrl = chars(s).some((c) => !isPrintable(cpOf(c)) || c === "\u0085" || c === "\r" || c === "\t");
    const multi = s.includes("\n");
    let used: string = style;
    if (style === "auto")
      used = yamlPlainSafe(s) ? "plain" : !hasCtrl && !multi && s !== "" ? "single" : multi && yamlLiteral(s) ? "literal" : "double";
    let text: string;
    if (used === "plain") {
      if (!yamlPlainSafe(s))
        fail("NOT_PLAIN", [
          "This text cannot be a plain YAML scalar without changing its meaning; use auto, single or double.",
          "អត្ថបទនេះមិនអាចជា plain scalar បានទេ។",
        ]);
      text = s;
    } else if (used === "single") {
      if (hasCtrl || multi)
        fail("NOT_SINGLE", [
          "Control characters and line breaks need the double-quoted style.",
          "តួអក្សរបញ្ជា និងការបំបែកបន្ទាត់ត្រូវការរចនាបថ double-quoted។",
        ]);
      text = `'${s.replace(/'/g, "''")}'`;
    } else if (used === "literal") {
      const l = yamlLiteral(s);
      if (!l)
        fail("NOT_LITERAL", [
          "This text cannot use a literal block (leading space, control characters or empty); use double.",
          "អត្ថបទនេះមិនអាចប្រើ literal block បានទេ។",
        ]);
      text = l!;
    } else text = yamlDouble(s);
    return { text, meta: { style: used } };
  },
  unescape(s) {
    return { text: yamlScalar(s) };
  },
};

const oddBackslashEnd = (l: string): boolean => (/\\*$/.exec(l)![0].length & 1) === 1;

/** YAML flow-scalar line folding: one break becomes a space, N blank lines become N newlines, `\` at line end joins without space. */
function foldFlow(body: string, escaped: boolean): string {
  if (!/[\n\r]/.test(body)) return body;
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const last = lines.length - 1;
  const prep = (idx: number): { text: string; esc: boolean } => {
    let l = idx > 0 ? lines[idx].replace(/^[ \t]+/, "") : lines[idx];
    if (idx === last) return { text: l, esc: false };
    if (escaped && oddBackslashEnd(l)) return { text: l.slice(0, -1), esc: true };
    const m = /[ \t]+$/.exec(l);
    if (m) l = escaped && oddBackslashEnd(l.slice(0, m.index)) ? l.slice(0, m.index + 1) : l.slice(0, m.index);
    return { text: l, esc: false };
  };
  let out = "";
  let idx = 0;
  while (idx <= last) {
    const p = prep(idx);
    out += p.text;
    if (idx === last) break;
    if (p.esc) {
      idx++;
      continue;
    }
    let j = idx + 1;
    while (j < last && lines[j].trim() === "") j++;
    out += j - idx - 1 > 0 ? "\n".repeat(j - idx - 1) : " ";
    idx = j;
  }
  return out;
}

function yamlBlock(t: string): string {
  const m = /^([|>])([1-9]?)([+-]?)([1-9]?)[ \t]*(?:#.*)?(?:\n([\s\S]*))?$/.exec(t);
  if (!m) return fail("BAD_YAML", ["Invalid block scalar header.", "ក្បាល block scalar មិនត្រឹមត្រូវ។"]);
  const [, kind, ind1, chomp, ind2, rest = ""] = m;
  const lines = rest.replace(/\r\n?/g, "\n").split("\n");
  const first = lines.find((l) => l.trim() !== "");
  const explicit = Number(ind1 || ind2) || 0;
  const indent = explicit || (first ? first.length - first.trimStart().length : 0);
  const body = lines.map((l) => l.slice(indent));
  let end = body.length;
  while (end > 0 && body[end - 1].trim() === "") end--;
  const content = body.slice(0, end);
  const trailing = body.length - end;
  if (!content.length) return chomp === "+" ? "\n".repeat(Math.max(0, trailing - 1)) : "";
  let value = content[0];
  for (let i = 1; i < content.length; i++) {
    const l = content[i];
    const prev = content[i - 1];
    if (kind === "|") value += `\n${l}`;
    else if (l === "") value += "\n";
    else if (prev === "") value += l;
    else if (/^[ \t]/.test(l) || /^[ \t]/.test(prev)) value += `\n${l}`;
    else value += ` ${l}`;
  }
  return chomp === "-" ? value : chomp === "+" ? value + "\n".repeat(Math.max(1, trailing)) : `${value}\n`;
}

function yamlScalar(text: string): string {
  const head = text.replace(/^\s+/, "");
  if (/^[|>]/.test(head)) return yamlBlock(head);
  const t = head.replace(/\s+$/, "");
  if (t.length >= 2 && t[0] === "'" && t[t.length - 1] === "'") {
    const inner = t.slice(1, -1);
    for (let i = 0; i < inner.length; i++) {
      if (inner[i] !== "'") continue;
      if (inner[i + 1] === "'") i++;
      else badEscape("YAML", "'", i + 1, "an unescaped single quote");
    }
    return foldFlow(inner, false).replace(/''/g, "'");
  }
  if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') {
    const h: Handler = (str, i, out) => {
      const c = str[i];
      const map: Record<string, string> = {
        0: "\0",
        a: "\x07",
        b: "\b",
        t: "\t",
        "\t": "\t",
        n: "\n",
        v: "\v",
        f: "\f",
        r: "\r",
        e: "\x1b",
        " ": " ",
        '"': '"',
        "/": "/",
        "\\": "\\",
        N: "\u0085",
        _: "\u00a0",
        L: "\u2028",
        P: "\u2029",
      };
      if (c in map) out.text(map[c]);
      else if (c === "x" || c === "u" || c === "U") {
        const n = c === "x" ? 2 : c === "u" ? 4 : 8;
        const r = readHex(str, i + 1, n, n);
        if (!r || r[0] > 0x10ffff || isLone(r[0])) return badEscape("YAML", `\\${c}`, i - 1, `needs ${n} hex digits of a valid character`);
        out.cp(r[0]);
        return i + 1 + n;
      } else return badEscape("YAML", `\\${c}`, i - 1);
      return i + 1;
    };
    return unescapeBackslash(foldFlow(t.slice(1, -1), true), h, "YAML").done();
  }
  return foldFlow(t, false);
}

// ---- Regex ----------------------------------------------------------------------------------------------------------------
const regex: Lang = {
  escape(s, o) {
    const flavor = o.choice("flavor", ["javascript", "pcre", "python", "java"], "javascript");
    let out = "";
    if (flavor === "javascript") {
      const cls = o.choice("context", ["pattern", "class"], "pattern") === "class";
      const slash = o.bool("escapeSlash", true);
      const v = o.bool("unicodeSets");
      for (const ch of chars(s)) {
        const hit =
          /[\\^$.*+?()[\]{}|]/.test(ch) ||
          (ch === "/" && (slash || cls)) ||
          (ch === "-" && cls) ||
          (v && cls && /[&!#%,:;<=>@`~]/.test(ch));
        out += hit ? `\\${ch}` : ch;
      }
    } else if (flavor === "python") {
      for (const ch of chars(s)) out += /[()[\]{}?*+\-|^$\\.&~# \t\n\r\v\f]/.test(ch) ? `\\${ch}` : ch;
    } else if (flavor === "pcre") {
      const d = o.str("delimiter", "/") ?? "";
      if (chars(d).length > 1) fail("BAD_DELIM", ["The delimiter must be one character or empty.", "delimiter ត្រូវមាន 1 តួអក្សរ ឬទទេ។"]);
      for (const ch of chars(s)) out += ch === "\0" ? "\\000" : /[.\\+*?[^\]$(){}=!<>|:\-#]/.test(ch) || (d && ch === d) ? `\\${ch}` : ch;
    } else if (o.choice("javaStyle", ["escape", "quote"], "escape") === "quote") {
      out = `\\Q${s.replace(/\\E/g, "\\E\\\\E\\Q")}\\E`;
    } else for (const ch of chars(s)) out += /[\\^$.|?*+()[\]{}\-&~#]/.test(ch) ? `\\${ch}` : ch;
    return { text: out, meta: { flavor } };
  },
  unescape(s, o) {
    const flavor = o.choice("flavor", ["javascript", "pcre", "python", "java"], "javascript");
    const lenient = o.bool("lenient");
    const MARK = "\u0000BS\u0000";
    const body =
      flavor === "java" && s.includes("\\Q") ? s.replace(/\\Q([\s\S]*?)(?:\\E|$)/g, (_, lit: string) => lit.replace(/\\/g, MARK)) : s;
    const h: Handler = (str, i, out) => {
      const c = str[i];
      if (flavor === "pcre" && str.startsWith("000", i)) {
        out.text("\0");
        return i + 3;
      }
      if (/[A-Za-z0-9]/.test(c)) {
        if (!lenient)
          return badEscape("regex", `\\${c}`, i - 1, "this is a regex token, not an escaped literal (turn on lenient to keep it)");
        out.text(`\\${c}`);
      } else out.text(c);
      return i + 1;
    };
    return { text: unescapeBackslash(body, h, "regex").done().replaceAll(MARK, "\\") };
  },
};

// ---- Shell ----------------------------------------------------------------------------------------------------------------
function shellOne(s: string, style: string, ascii: boolean): string {
  if (s.includes("\0")) NUL_ERR("a shell argument (the operating system ends C strings at NUL)");
  if (style === "minimal" && /^[A-Za-z0-9_@%+:,./-]+$/.test(s)) return s;
  if (style !== "ansi") return `'${s.replace(/'/g, "'\\''")}'`;
  let out = "";
  for (const ch of chars(s)) {
    const cp = cpOf(ch);
    const named = ({ 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\e" } as Record<number, string>)[cp];
    if (ch === "\\") out += "\\\\";
    else if (ch === "'") out += "\\'";
    else if (named) out += named;
    else if (cp < 0x20 || cp === 0x7f) out += `\\${oct3(cp)}`;
    else if (cp > 0x7e && (ascii || isLone(cp))) out += Array.from(utf8(isLone(cp) ? "\ufffd" : ch), (b) => `\\${oct3(b)}`).join("");
    else out += ch;
  }
  return `$'${out}'`;
}

function ansiC(raw: string): string {
  const h: Handler = (str, j, o2) => {
    const d = str[j];
    const map: Record<string, string> = {
      a: "\x07",
      b: "\b",
      e: "\x1b",
      E: "\x1b",
      f: "\f",
      n: "\n",
      r: "\r",
      t: "\t",
      v: "\v",
      "\\": "\\",
      "'": "'",
      '"': '"',
      "?": "?",
    };
    if (d in map) o2.text(map[d]);
    else if (/[0-7]/.test(d)) {
      const m = /^[0-7]{1,3}/.exec(str.slice(j))![0];
      o2.byte(parseInt(m, 8) & 255);
      return j + m.length;
    } else if (d === "x") {
      const r = readHex(str, j + 1, 1, 2);
      if (!r) return badEscape("shell", "\\x", j - 1);
      o2.byte(r[0]);
      return j + 1 + r[1];
    } else if (d === "u" || d === "U") {
      const r = readHex(str, j + 1, 1, d === "u" ? 4 : 8);
      if (!r || r[0] > 0x10ffff) return badEscape("shell", `\\${d}`, j - 1);
      o2.cp(r[0]);
      return j + 1 + r[1];
    } else o2.text(`\\${d}`);
    return j + 1;
  };
  return unescapeBackslash(raw, h, "shell").done();
}

const shell: Lang = {
  escape(s, o) {
    const style = o.choice("style", ["single", "minimal", "ansi"], "single");
    const ascii = o.bool("asciiOnly");
    const items = o.bool("perLine")
      ? s
          .replace(/\r\n?/g, "\n")
          .split("\n")
          .filter((l, i, a) => l !== "" || i < a.length - 1)
      : [s];
    const hint = items.some((x) => x.startsWith("-"))
      ? "an argument starts with '-': put -- before it, or it may be read as an option"
      : "";
    return {
      text: items.map((x) => shellOne(x, style, ascii)).join(" "),
      meta: {
        arguments: items.length,
        ...(hint ? { hint } : {}),
        ...(items.includes("") ? { note: "an empty argument is written as ''" } : {}),
      },
    };
  },
  unescape(s) {
    const out = new Out();
    const t = s.replace(/^\s+|\s+$/g, "");
    let i = 0;
    const bad = (why: string): never =>
      fail("BAD_SHELL", ["Cannot read this shell word at position {pos}: {why}.", "មិនអាចអានពាក្យ shell នៅទីតាំង {pos}៖ {why}។"], {
        pos: i + 1,
        why,
      });
    while (i < t.length) {
      const c = t[i];
      if (c === "'") {
        const e = t.indexOf("'", i + 1);
        if (e < 0) bad("unterminated single quote");
        out.text(t.slice(i + 1, e));
        i = e + 1;
      } else if (c === '"') {
        i++;
        for (;;) {
          if (i >= t.length) bad("unterminated double quote");
          const d = t[i];
          if (d === '"') {
            i++;
            break;
          }
          if (d === "$" || d === "`") bad("variable or command substitution inside double quotes cannot be resolved here");
          const n = t[i + 1];
          if (d === "\\" && n === "\n") i += 2;
          else if (d === "\\" && n !== undefined && /["\\$`]/.test(n)) {
            out.text(n);
            i += 2;
          } else {
            out.text(d);
            i++;
          }
        }
      } else if (c === "$" && t[i + 1] === "'") {
        const start = i;
        i += 2;
        let raw = "";
        while (i < t.length && t[i] !== "'") {
          if (t[i] === "\\") {
            raw += t.slice(i, i + 2);
            i += 2;
          } else raw += t[i++];
        }
        if (i >= t.length) {
          i = start;
          bad("unterminated $'...' quote");
        }
        i++;
        out.text(ansiC(raw));
      } else if (c === "\\") {
        if (i + 1 >= t.length) bad("a trailing backslash");
        if (t[i + 1] !== "\n") out.text(t[i + 1]);
        i += 2;
      } else if (/\s/.test(c)) bad("unquoted whitespace: this tool reads one shell word");
      else if (/[;&|<>()$`*?[\]{}~#!]/.test(c)) bad(`the unquoted character ${JSON.stringify(c)} has a special meaning in the shell`);
      else {
        out.text(c);
        i++;
      }
    }
    return { text: out.done() };
  },
};

// ---- PowerShell -----------------------------------------------------------------------------------------------------------
const PS_SINGLE = "'\u2018\u2019\u201a\u201b";
const PS_DOUBLE = '"\u201c\u201d\u201e';
/** Windows command-line rules (CommandLineToArgvW) applied up front, for PowerShell 5.1 which re-quotes native arguments without escaping. */
const cmdLineArg = (s: string): string => {
  const e = s.replace(/(\\*)"/g, '$1$1\\"');
  return /\s/.test(e) || e === "" ? e.replace(/(\\+)$/, "$1$1") : e;
};

const powershell: Lang = {
  escape(s, o) {
    const style = o.choice("style", ["single", "double"], "single");
    const legacy = o.bool("nativeLegacy");
    if (s.includes("\0") && style === "single") NUL_ERR("a single-quoted PowerShell string");
    const t = legacy ? cmdLineArg(s) : s;
    let out = "";
    if (style === "single") {
      for (const ch of chars(t)) out += PS_SINGLE.includes(ch) ? ch + ch : ch;
      return {
        text: `'${out}'`,
        meta: {
          style,
          ...(legacy ? { note: "pre-escaped for Windows PowerShell 5.1 native command arguments (CommandLineToArgvW rules)" } : {}),
        },
      };
    }
    for (const ch of chars(t)) {
      const cp = cpOf(ch);
      const named = ({ 0: "`0", 7: "`a", 8: "`b", 9: "`t", 10: "`n", 11: "`v", 12: "`f", 13: "`r" } as Record<number, string>)[cp];
      if (ch === "`" || ch === "$" || PS_DOUBLE.includes(ch)) out += `\`${ch}`;
      else if (named) out += named;
      else if (cp < 0x20 || cp === 0x7f)
        fail(
          "CTRL_CHAR",
          [
            "Control character U+{cp} has no portable double-quoted escape; use the single-quoted style.",
            "តួអក្សរបញ្ជា U+{cp} គ្មាន escape ចល័តក្នុង double-quote ទេ។",
          ],
          { cp: hx(cp, 4) },
        );
      else out += ch;
    }
    return { text: `"${out}"`, meta: { style, note: "the dollar sign, backtick and all double-quote lookalikes are escaped" } };
  },
  unescape(s) {
    const t = s.trim();
    const open = t[0];
    const close = t[t.length - 1];
    const inner = t.slice(1, -1);
    if (t.length >= 2 && PS_SINGLE.includes(open) && PS_SINGLE.includes(close)) {
      let out = "";
      for (let i = 0; i < inner.length; i++) {
        if (!PS_SINGLE.includes(inner[i])) out += inner[i];
        else if (PS_SINGLE.includes(inner[i + 1] ?? "")) out += inner[++i];
        else badEscape("PowerShell", inner[i], i, "a single quote must be doubled inside single quotes");
      }
      return { text: out };
    }
    if (t.length >= 2 && PS_DOUBLE.includes(open) && PS_DOUBLE.includes(close)) {
      let out = "";
      for (let i = 0; i < inner.length; i++) {
        const c = inner[i];
        if (c === "`") {
          const n = inner[++i];
          if (n === undefined) badEscape("PowerShell", "`", i - 1, "a trailing backtick");
          out +=
            ({ 0: "\0", a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", e: "\x1b" } as Record<string, string>)[n] ?? n;
        } else if (PS_DOUBLE.includes(c)) {
          if (!PS_DOUBLE.includes(inner[i + 1] ?? "")) badEscape("PowerShell", c, i, "a double quote must be doubled or escaped");
          out += inner[++i];
        } else if (c === "$") badEscape("PowerShell", "$", i, "variable or subexpression expansion cannot be resolved here");
        else out += c;
      }
      return { text: out };
    }
    return { text: s, meta: { note: "no surrounding quotes found: the text was returned as it is" } };
  },
};

// ---- CSS ------------------------------------------------------------------------------------------------------------------
/** CSS.escape() from the CSSOM specification. */
export function cssEscapeIdent(value: string): string {
  const cs = chars(value);
  let out = "";
  cs.forEach((ch, i) => {
    const cp = cpOf(ch);
    const digit = cp >= 0x30 && cp <= 0x39;
    if (cp === 0) out += "\ufffd";
    else if ((cp >= 1 && cp <= 0x1f) || cp === 0x7f || (i === 0 && digit) || (i === 1 && digit && cs[0] === "-"))
      out += `\\${cp.toString(16)} `;
    else if (i === 0 && ch === "-" && cs.length === 1) out += "\\-";
    else if (cp >= 0x80 || ch === "-" || ch === "_" || /[0-9A-Za-z]/.test(ch)) out += ch;
    else out += `\\${ch}`;
  });
  return out;
}

function cssUnescapeText(body: string, string: boolean): string {
  let out = "";
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== "\\") {
      out += body[i];
      continue;
    }
    const n = body[i + 1];
    if (n === undefined) {
      out += string ? "" : "\ufffd";
      break;
    }
    const m = /^[0-9a-fA-F]{1,6}/.exec(body.slice(i + 1));
    if (m) {
      const cp = parseInt(m[0], 16);
      out += cp === 0 || cp > 0x10ffff || isLone(cp) ? "\ufffd" : String.fromCodePoint(cp);
      i += m[0].length;
      if (body[i + 1] === "\r" && body[i + 2] === "\n") i += 2;
      else if (/[ \t\n\r\f]/.test(body[i + 1] ?? "x")) i += 1;
    } else if (n === "\n" || n === "\r" || n === "\f") {
      if (!string)
        fail("BAD_ESCAPE", [
          "A backslash followed by a line break is not valid in an identifier.",
          "backslash តាមដោយការបំបែកបន្ទាត់មិនត្រឹមត្រូវក្នុង identifier ទេ។",
        ]);
      i += n === "\r" && body[i + 2] === "\n" ? 2 : 1;
    } else {
      const cp = body.codePointAt(i + 1)!;
      out += String.fromCodePoint(cp);
      i += cp > 0xffff ? 2 : 1;
    }
  }
  return out;
}

const css: Lang = {
  escape(s, o) {
    if (o.choice("context", ["identifier", "string"], "identifier") === "identifier") return { text: cssEscapeIdent(s) };
    let out = "";
    for (const ch of chars(s)) {
      const cp = cpOf(ch);
      if (cp === 0) out += "\ufffd";
      else if (ch === '"' || ch === "\\") out += `\\${ch}`;
      else if (cp < 0x20 || cp === 0x7f) out += `\\${cp.toString(16)} `;
      else out += ch;
    }
    return { text: o.bool("wrap", true) ? `"${out}"` : out };
  },
  unescape(s, o) {
    const string = o.choice("context", ["identifier", "string"], "identifier") === "string";
    return { text: cssUnescapeText(string ? unquote(s, ['"', "'"]) : s, string) };
  },
};

// ---- Markdown -------------------------------------------------------------------------------------------------------------
const MD_ENTITY = /^&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/;
const MD_NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

function mdLine(rest: string, esc: (ch: string) => string, table: boolean): string {
  let body = "";
  for (let i = 0; i < rest.length;) {
    const ch = String.fromCodePoint(rest.codePointAt(i)!);
    if (ch === "&") body += MD_ENTITY.test(rest.slice(i)) ? esc(ch) : ch;
    else if (/[\\`*_[\]<~]/.test(ch) || (table && ch === "|")) body += esc(ch);
    else body += ch;
    i += ch.length;
  }
  return body;
}

const markdown: Lang = {
  escape(s, o) {
    const block = o.choice("context", ["block", "inline"], "block") === "block";
    const entity = o.choice("style", ["backslash", "entity"], "backslash") === "entity";
    const table = o.bool("table");
    const esc = (ch: string): string => (entity ? `&#${ch.codePointAt(0)};` : `\\${ch}`);
    const out = s
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => {
        let lead = "";
        let rest = line;
        if (block) {
          const ws = /^[ \t]*/.exec(line)![0];
          let cols = 0;
          for (const c of ws) cols += c === "\t" ? 4 - (cols % 4) : 1;
          lead = cols >= 4 ? (ws[0] === "\t" ? "&#9;" : "&#32;") + ws.slice(1) : ws;
          rest = line.slice(ws.length);
        }
        let body = mdLine(rest, esc, table);
        if (block) {
          if (/^#{1,6}(?:[ \t]|$)/.test(rest)) body = esc("#") + body.slice(1);
          else if (/^[-+](?:[ \t]|$)/.test(rest)) body = esc(rest[0]) + body.slice(1);
          else if (/^\d{1,9}[.)](?:[ \t]|$)/.test(rest)) {
            const d = /^\d+/.exec(rest)![0].length;
            body = rest.slice(0, d) + esc(rest[d]) + body.slice(d + 1);
          } else if (rest.startsWith(">")) body = esc(">") + body.slice(1);
          else if (/^[-=]+[ \t]*$/.test(rest)) body = esc(rest[0]) + body.slice(1);
        }
        return lead + body;
      });
    return { text: out.join("\n"), meta: { context: block ? "block" : "inline", style: entity ? "entity" : "backslash" } };
  },
  unescape(s, o) {
    let t = s.replace(/\\([!-/:-@[-`{-~])/g, "$1");
    if (o.bool("entities", true)) {
      t = t.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z]+));/g, (m, d?: string, h?: string, n?: string) => {
        if (n) return MD_NAMED[n] ?? m;
        const cp = d ? Number(d) : parseInt(h!, 16);
        return cp === 0 || cp > 0x10ffff || isLone(cp) ? "\ufffd" : String.fromCodePoint(cp);
      });
    }
    return { text: t };
  },
};

export const DATA_LANGS = { sql, csv, yaml, regex, shell, powershell, css, markdown } as const;
