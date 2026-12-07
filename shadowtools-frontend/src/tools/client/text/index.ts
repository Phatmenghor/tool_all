/* Text Tools (30), ported from text_clean / text_lines / text_extract / text_transform (+ text_common). */
import { ClientToolError, type ReportData, type ReportEngine, type TextOut } from "../shared/report";
import { Opts, R, MAX_INPUT_CHARS, MAX_SMALL_CHARS, dumpJson, textIn } from "../shared/opts";
import { D } from "../shared/decimal";
import { PyFloat, commaNum, pf, pyFixed, pyFloatRepr, pyRound } from "../shared/py";
import { makeRng } from "../shared/py-random";
import { casefold, cat, cpLen, cps, csvRead, csvRow, graphemes, isAlphaCh, isDigitCh, pyExpand, pyLstrip, pyRegex, pySplit, pyStrip, textwrap } from "../shared/pytext";
import DATA from "./text-data.json";

const T = DATA as unknown as {
  styles: Record<string, [string, Record<string, string>]>;
  combining: Record<string, [string, string]>;
  flipPairs: [string, string][];
  morse: Record<string, string>;
  natoCommon: string[];
  natoIcao: string[];
  digitsPlain: string[];
  digitsIcao: string[];
  natoRev: Record<string, string>;
  stop: string[];
};
const E = (code: string, msg: string) => new ClientToolError(code, msg);
const MAX_REGEX_PATTERN = 1000;
const MAX_REGEX_SUBJECT = 200_000;
const MAX_RESULT_CHARS = 4_000_000;
const MAX_LIST_ITEMS = 100_000;

const normNl = (s: string) => s.replace(/\r\n|\r|\n/g, "\n");
function splitLines(s: string): string[] {
  const parts = s.split(/\r\n|\r|\n/);
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  return parts;
}

function compileUserRegex(pattern: string, opts: { ignoreCase?: boolean; multiline?: boolean }): RegExp {
  if (pattern.length > MAX_REGEX_PATTERN) throw E("PATTERN_TOO_LONG", `The pattern is longer than ${MAX_REGEX_PATTERN} characters.`);
  let re: RegExp;
  try {
    re = pyRegex(pattern, opts);
  } catch (e) {
    throw E("INVALID_REGEX", `Invalid regular expression: ${e instanceof Error ? e.message.replace(/^Invalid regular expression: /, "") : "error"}.`);
  }
  const groups = (new RegExp(`${re.source}|`, re.flags).exec("")?.length ?? 1) - 1;
  if (groups > 50) throw E("PATTERN_TOO_COMPLEX", "The pattern has more than 50 capture groups.");
  return re;
}

function checkRegexSubject(s: string) {
  if (s.length > MAX_REGEX_SUBJECT) {
    throw E("REGEX_INPUT_TOO_LONG", `Regular-expression mode accepts up to ${commaNum(MAX_REGEX_SUBJECT)} characters of text. Use plain text mode for longer text.`);
  }
}

const sortKey = (a: string, b: string) => {
  const [x, y] = [casefold(a), casefold(b)];
  if (x !== y) return x < y ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
};

function cleanItems(items: string[], unique: boolean, sort: string): string[] {
  let out = unique ? [...new Set(items)] : [...items];
  if (sort === "az") out = out.sort(sortKey);
  else if (sort === "za") out = out.sort(sortKey).reverse();
  return out;
}

function listResult(found: string[], unique: boolean, sort: string, fmt: string, emptyMessage: string, meta: ReportData = {}): TextOut {
  const out = cleanItems(found, unique, sort);
  const m = { found: found.length, listed: out.length, ...meta };
  if (!out.length) return R(emptyMessage, "result.txt", m);
  if (fmt === "json") return R(dumpJson(out, 2), "result.json", m);
  if (fmt === "comma") return R(out.join(", "), "result.txt", m);
  return R(out.join("\n"), "result.txt", m);
}

// ================================================================================================= group 1: clean
const SPECIAL_SPACES = /[\xa0  -   　]/g;

function removeExtraSpaces(o: Opts): TextOut {
  let s = textIn(o);
  const trim = o.bool("trimLines", true);
  const keepIndent = o.bool("keepIndent", false);
  if (o.bool("fixSpecial", true)) s = s.replace(SPECIAL_SPACES, " ");
  const out = splitLines(s).map((line) => {
    let indent = "";
    if (keepIndent) {
      const body = pyLstrip(line, " \t");
      indent = line.slice(0, line.length - body.length);
      line = body;
    }
    line = line.replace(/[ \t]+/g, " ");
    if (trim) line = pyStrip(line, " ");
    return indent + line;
  });
  const result = out.join("\n");
  return R(result, "result.txt", { charsRemoved: cpLen(s) - cpLen(result) });
}

function removeLineBreaks(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const kind = o.choice("replaceWith", ["space", "nothing", "comma", "custom"] as const, "space");
  const rep = ({ space: " ", nothing: "", comma: ", " } as Record<string, string>)[kind] ?? (o.str("custom", "", false, null, 100) || "");
  const trim = o.bool("trim", true);
  const one = (block: string) => block.split("\n").map((p) => (trim ? pyStrip(p) : p)).filter((p) => pyStrip(p)).join(rep);
  let result: string;
  if (o.bool("keepParagraphs", false)) result = s.split(/\n[ \t]*\n+/).map(one).filter(Boolean).join("\n\n");
  else result = one(s);
  const count = (x: string) => x.split("\n").length - 1;
  return R(result, "result.txt", { lineBreaksRemoved: count(s) - count(result) });
}

function addLineBreaks(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const mode = o.choice("mode", ["width", "sentence", "words", "delimiter"] as const, "width");
  let result: string;
  if (mode === "width") {
    const width = o.int("width", 80, 10, 500) || 80;
    result = s.split("\n").flatMap((line) => {
      const w = textwrap(line, width);
      return w.length ? w : [""];
    }).join("\n");
  } else if (mode === "sentence") {
    result = s.replace(/([.!?…]+["'”’)\]]*)[ \t]+/g, "$1\n");
    result = result.replace(/([។៕]+)[ \t]*(?=[^\s])/gu, "$1\n");
  } else if (mode === "words") {
    const n = o.int("words", 10, 1, 200) || 10;
    const out: string[] = [];
    for (const line of s.split("\n")) {
      const w = pySplit(line);
      if (w.length) for (let i = 0; i < w.length; i += n) out.push(w.slice(i, i + n).join(" "));
      else out.push("");
    }
    result = out.join("\n");
  } else {
    const delim = o.str("delimiter", null, true, null, 100) || "";
    const keep = o.bool("keepDelimiter", true);
    result = s.split(delim).join((keep ? delim : "") + "\n");
    result = result.split("\n").map((ln) => pyLstrip(ln, " \t")).join("\n");
  }
  return R(result, "result.txt", { lines: result.split("\n").length });
}

function removeEmptyLines(o: Opts): TextOut {
  const lines = splitLines(textIn(o));
  const ws = o.bool("whitespaceOnly", true);
  const mode = o.choice("mode", ["all", "collapse"] as const, "all");
  const empty = (ln: string) => (ws ? !pyStrip(ln) : ln === "");
  let out: string[] = [];
  if (mode === "all") out = lines.filter((ln) => !empty(ln));
  else {
    let prevEmpty = o.bool("trimEnds", true);
    for (const ln of lines) {
      if (empty(ln)) {
        if (prevEmpty) continue;
        prevEmpty = true;
        out.push(ws ? "" : ln);
      } else {
        prevEmpty = false;
        out.push(ln);
      }
    }
    if (o.bool("trimEnds", true)) while (out.length && empty(out[out.length - 1])) out.pop();
  }
  return R(out.join("\n"), "result.txt", { linesRemoved: lines.length - out.length });
}

function stripPunctuationSymbols(o: Opts): TextOut {
  const s = textIn(o);
  const what = o.choice("remove", ["both", "punctuation", "symbols"] as const, "both");
  const keep = new Set(cps(o.str("keep", "", false, null, 200) || ""));
  const cats = { both: ["P", "S"], punctuation: ["P"], symbols: ["S"] }[what];
  const rep = o.choice("replaceWith", ["nothing", "space"] as const, "nothing") === "space" ? " " : "";
  let removed = 0;
  let result = cps(s).map((ch) => {
    if (!keep.has(ch) && cats.some((c) => cat(ch, c))) {
      removed += 1;
      return rep;
    }
    return ch;
  }).join("");
  if (rep) result = normNl(result).split("\n").map((ln) => pyStrip(ln.replace(/[ \t]{2,}/g, " "), " ")).join("\n");
  return R(result, "result.txt", { removed });
}

const INVISIBLE_SAFE = /[﻿⁠\xad‎‏‪-‮⁦-⁩]/g;
const INVISIBLE_ALL = /[﻿⁠\xad​‌‍‎‏‪-‮⁦-⁩]/g;
const SIMPLIFY: Record<string, string> = {
  "‘": "'", "’": "'", "‚": "'", "‛": "'", "′": "'", "“": '"', "”": '"', "„": '"', "‟": '"', "″": '"',
  "–": "-", "—": "-", "−": "-", "‐": "-", "‑": "-", "‒": "-", "―": "-", "…": "...",
};

function normalizeUnicodeText(o: Opts): TextOut {
  let s = textIn(o);
  const original = s;
  const form = o.choice("form", ["NFC", "NFD", "NFKC", "NFKD"] as const, "NFC");
  const inv = o.choice("invisible", ["safe", "none", "all"] as const, "safe");
  if (inv === "safe") s = s.replace(INVISIBLE_SAFE, "");
  else if (inv === "all") s = s.replace(INVISIBLE_ALL, "");
  if (o.bool("fixSpaces", true)) s = s.replace(SPECIAL_SPACES, " ");
  if (o.bool("simplifyPunctuation", false)) s = cps(s).map((c) => SIMPLIFY[c] ?? c).join("");
  s = s.normalize(form);
  if (o.bool("stripAccents", false)) {
    s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    s = s.normalize(form === "NFC" || form === "NFKC" ? form : "NFC");
  }
  return R(s, "result.txt", { charsBefore: cpLen(original), charsAfter: cpLen(s), changed: s !== original });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

function findAndReplaceText(o: Opts): TextOut {
  const s = textIn(o);
  const find = o.str("find", null, true, null, 1001) || "";
  if (find.length > 1000) throw E("PATTERN_TOO_LONG", "The text to find is longer than 1,000 characters.");
  const repl = o.str("replace", "", false, null, 5000) || "";
  const mode = o.choice("mode", ["plain", "word", "regex"] as const, "plain");
  const ic = !o.bool("caseSensitive", true);
  const limit = o.int("maxReplacements", 0, 0, 1_000_000) || 0;
  let re: RegExp;
  let piece: (m: RegExpExecArray) => string;
  if (mode === "regex") {
    checkRegexSubject(s);
    re = compileUserRegex(find, { ignoreCase: ic, multiline: o.bool("multiline", true) });
    piece = (m) => {
      try {
        return pyExpand(repl, m);
      } catch {
        throw E("INVALID_REPLACEMENT", "The replacement refers to a group that does not exist (use \\1 or \\g<name>).");
      }
    };
  } else {
    let pat = escapeRe(find);
    if (mode === "word") pat = `(?<![\\p{L}\\p{N}_])${pat}(?![\\p{L}\\p{N}_])`;
    re = new RegExp(pat, ic ? "giu" : "gu");
    piece = () => repl;
  }
  const out: string[] = [];
  let pos = 0;
  let size = 0;
  let count = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m[0] === "") {
      re.lastIndex += 1;
      continue;
    }
    out.push(s.slice(pos, m.index));
    const p = piece(m);
    out.push(p);
    size += cpLen(s.slice(pos, m.index)) + cpLen(p);
    if (size > MAX_RESULT_CHARS) throw E("RESULT_TOO_LARGE", "The result would be too large. Use a shorter replacement or fewer matches.");
    pos = m.index + m[0].length;
    count += 1;
    if (limit && count >= limit) break;
  }
  out.push(s.slice(pos));
  return R(out.join(""), "result.txt", { replacements: count });
}

function indentUnindentText(o: Opts): TextOut {
  const lines = splitLines(textIn(o));
  const action = o.choice("action", ["indent", "unindent"] as const, "indent");
  const size = o.int("size", 4, 1, 16) || 4;
  const style = o.choice("style", ["spaces", "tabs"] as const, "spaces");
  const skipEmpty = o.bool("skipEmpty", true);
  const pad = style === "spaces" ? " ".repeat(size) : "\t".repeat(size);
  let changed = 0;
  const out = lines.map((ln) => {
    if (action === "indent") {
      if (skipEmpty && !pyStrip(ln)) return ln;
      changed += 1;
      return pad + ln;
    }
    let cols = 0;
    let i = 0;
    while (i < ln.length && cols < size && (ln[i] === " " || ln[i] === "\t")) {
      if (ln[i] === "\t") {
        i += 1;
        break;
      }
      cols += 1;
      i += 1;
    }
    if (i) changed += 1;
    return ln.slice(i);
  });
  return R(out.join("\n"), "result.txt", { linesChanged: changed });
}

// ================================================================================================= group 2: lines
function reverseText(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const mode = o.choice("mode", ["characters", "words", "lines", "letters-in-words"] as const, "characters");
  let result: string;
  if (mode === "characters") result = graphemes(s).reverse().join("");
  else if (mode === "words") result = s.split("\n").map((ln) => pySplit(ln).reverse().join(" ")).join("\n");
  else if (mode === "lines") result = splitLines(s).reverse().join("\n");
  else result = s.replace(/\S+/gu, (w) => graphemes(w).reverse().join(""));
  return R(result, "result.txt", { mode });
}

function shuffleLines(o: Opts): TextOut {
  let lines = splitLines(textIn(o));
  if (o.bool("removeEmpty", false)) lines = lines.filter((ln) => pyStrip(ln));
  const seed = o.str("seed", null, false, null, 200);
  const rng = makeRng(seed || null);
  let head: string[] = [];
  if (o.bool("keepFirst", false) && lines.length) [head, lines] = [lines.slice(0, 1), lines.slice(1)];
  rng.shuffle(lines);
  return R([...head, ...lines].join("\n"), "result.txt", { lines: lines.length + head.length, seeded: !!seed });
}

const NUM_STYLES: Record<string, string> = { dot: ". ", paren: ") ", colon: ": ", tab: "\t", space: " ", dash: " - " };

function addLineNumbers(o: Opts): TextOut {
  const lines = splitLines(textIn(o));
  const st = o.int("start", 1, 0, 1_000_000_000);
  const start = st === null ? 1 : st;
  const step = o.int("step", 1, 1, 1000) || 1;
  const style = o.choice("style", [...Object.keys(NUM_STYLES), "custom"], "dot");
  const sep = style === "custom" ? o.str("custom", ". ", false, null, 20) || ". " : NUM_STYLES[style];
  const pad = o.choice("pad", ["none", "spaces", "zeros"] as const, "none");
  const skipEmpty = o.bool("skipEmpty", false);
  const numbered = lines.filter((ln) => !(skipEmpty && !pyStrip(ln))).length;
  const width = String(start + Math.max(numbered - 1, 0) * step).length;
  let n = start;
  const out = lines.map((ln) => {
    if (skipEmpty && !pyStrip(ln)) return ln;
    let label = String(n);
    if (pad === "zeros") label = label.padStart(width, "0");
    else if (pad === "spaces") label = label.padStart(width, " ");
    n += step;
    return label + sep + ln;
  });
  return R(out.join("\n"), "result.txt", { numbered });
}

function addPrefixSuffixLines(o: Opts): TextOut {
  const lines = splitLines(textIn(o));
  const prefix = o.str("prefix", "", false, null, 1000) || "";
  const suffix = o.str("suffix", "", false, null, 1000) || "";
  if (!prefix && !suffix) throw E("MISSING_OPTION", "Type a prefix, a suffix or both.");
  const skipEmpty = o.bool("skipEmpty", true);
  const trim = o.bool("trim", false);
  const out = lines.map((ln) => {
    if (trim) ln = pyStrip(ln);
    return skipEmpty && !pyStrip(ln) ? ln : prefix + ln + suffix;
  });
  return R(out.join("\n"), "result.txt", { lines: out.length });
}

function filterLines(o: Opts): TextOut {
  const s = textIn(o);
  const pattern = o.str("pattern", null, true, null, 1001) || "";
  if (pattern.length > 1000) throw E("PATTERN_TOO_LONG", "The text to look for is longer than 1,000 characters.");
  const mode = o.choice("mode", ["contains", "starts", "ends", "equals", "regex"] as const, "contains");
  const keep = o.choice("action", ["keep", "remove"] as const, "keep") === "keep";
  const cs = o.bool("caseSensitive", false);
  const lines = splitLines(s);
  let hit: boolean[];
  if (mode === "regex") {
    checkRegexSubject(s);
    const re = compileUserRegex(pattern, { ignoreCase: !cs });
    hit = lines.map((ln) => {
      re.lastIndex = 0;
      return re.test(ln);
    });
  } else {
    const p = cs ? pattern : casefold(pattern);
    const test = { contains: (x: string) => x.includes(p), starts: (x: string) => x.startsWith(p), ends: (x: string) => x.endsWith(p), equals: (x: string) => x === p }[mode];
    hit = lines.map((ln) => test(cs ? ln : casefold(ln)));
  }
  const out = lines.filter((_, i) => hit[i] === keep);
  return R(out.join("\n"), "result.txt", { matched: hit.filter(Boolean).length, kept: out.length, total: lines.length });
}

const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const OUT_SEP: Record<string, string | null> = { same: null, comma: ",", tab: "\t", semicolon: ";", pipe: "|", space: " " };

function parseColumns(spec: string): (number | "last")[] {
  const out: (number | "last")[] = [];
  for (const part of spec.trim().split(/[,\s]+/)) {
    if (!part) continue;
    if (part.toLowerCase() === "last") {
      out.push("last");
      continue;
    }
    const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part);
    if (!m) throw E("INVALID_OPTION", `'${part}' is not a column number. Use numbers like 1, 3 or 2-4.`);
    const a = Number(m[1]);
    const b = Number(m[2] || a);
    if (a < 1 || b < a || b - a > 1000) throw E("INVALID_OPTION", `'${part}' is not a valid column range.`);
    for (let i = a - 1; i < b; i++) out.push(i);
  }
  if (!out.length) throw E("MISSING_OPTION", "Type the column number(s) to extract, for example 2 or 1,3.");
  if (out.length > 1000) throw E("INVALID_OPTION", "Too many columns selected.");
  return out;
}

function extractColumnFromText(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const cols = parseColumns(o.str("columns", null, true, null, 200) || "");
  const delim = o.choice("delimiter", ["comma", "semicolon", "tab", "pipe", "space", "whitespace", "custom"] as const, "comma");
  let rows: string[][];
  if (delim in DELIMS) rows = csvRead(s, DELIMS[delim]);
  else if (delim === "space") rows = s.split("\n").map((ln) => ln.split(" "));
  else if (delim === "whitespace") rows = s.split("\n").map((ln) => pySplit(ln));
  else {
    const c = o.str("custom", null, true, null, 50) || "";
    rows = s.split("\n").map((ln) => ln.split(c));
  }
  if (o.bool("skipHeader", false)) rows = rows.slice(1);
  const sepName = o.choice("outputSeparator", Object.keys(OUT_SEP), "same");
  const outSep = sepName !== "same" ? OUT_SEP[sepName] : DELIMS[delim] ?? (delim === "space" || delim === "whitespace" ? " " : null);
  const outLines = rows.map((row) => {
    if (!row.length) return "";
    const picked = cols.map((c) => {
      const idx = c === "last" ? row.length - 1 : c;
      return idx >= 0 && idx < row.length ? row[idx] : "";
    });
    if (picked.length === 1) return picked[0];
    if (outSep && outSep.length === 1 && outSep !== " ") return csvRow(picked, outSep, "");
    return picked.join(outSep || ", ");
  });
  return R(outLines.join("\n"), "result.txt", { rows: rows.length, columns: cols.length });
}

const JOIN_DELIMS: Record<string, string> = { comma: ",", semicolon: ";", space: " ", tab: "\t", pipe: "|", newline: "\n" };
const QUOTES: Record<string, string> = { none: "", single: "'", double: '"', backtick: "`" };

function joinSplitText(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const action = o.choice("action", ["join", "split"] as const, "join");
  const d = o.choice("delimiter", [...Object.keys(JOIN_DELIMS), "custom"], "comma");
  const delim = d === "custom" ? o.str("custom", null, true, null, 50) || "" : JOIN_DELIMS[d];
  const trim = o.bool("trim", true);
  const skipEmpty = o.bool("skipEmpty", true);
  let items: string[];
  let result: string;
  if (action === "join") {
    items = s.split("\n");
    if (trim) items = items.map((i) => pyStrip(i));
    if (skipEmpty) items = items.filter((i) => pyStrip(i));
    const q = QUOTES[o.choice("quote", Object.keys(QUOTES), "none")];
    items = items.map((i) => q + i + q);
    const glue = delim + (o.bool("addSpace", false) && [",", ";", "|"].includes(delim) ? " " : "");
    result = items.join(glue);
  } else {
    items = s.split(delim);
    if (trim) items = items.map((i) => pyStrip(i));
    if (skipEmpty) items = items.filter((i) => pyStrip(i));
    result = items.join("\n");
  }
  return R(result, "result.txt", { items: items.length });
}

function compareLists(o: Opts): TextOut {
  const aText = textIn(o, "input", true, MAX_INPUT_CHARS, "List A");
  const bText = textIn(o, "listB", true, MAX_INPUT_CHARS, "List B");
  if (aText.length + bText.length > MAX_INPUT_CHARS) throw E("INVALID_OPTION", "The two lists together are too long.");
  const trim = o.bool("trim", true);
  const cs = o.bool("caseSensitive", false);
  const skipEmpty = o.bool("skipEmpty", true);
  const mode = o.choice("mode", ["summary", "only-a", "only-b", "common", "union", "different"] as const, "summary");
  const prep = (t: string) => {
    const items = new Map<string, string>();
    for (const ln of splitLines(t)) {
      const v = trim ? pyStrip(ln) : ln;
      if (skipEmpty && !pyStrip(v)) continue;
      const k = cs ? v : casefold(v);
      if (!items.has(k)) items.set(k, v);
    }
    return items;
  };
  const [a, b] = [prep(aText), prep(bText)];
  const onlyA = [...a].filter(([k]) => !b.has(k)).map(([, v]) => v);
  const onlyB = [...b].filter(([k]) => !a.has(k)).map(([, v]) => v);
  const common = [...a].filter(([k]) => b.has(k)).map(([, v]) => v);
  const union = [...a.values(), ...onlyB];
  const meta = { onlyA: onlyA.length, onlyB: onlyB.length, common: common.length, union: union.length };
  let result: string;
  if (mode === "summary") {
    const block = (title: string, items: string[]) => `${title} (${items.length}):\n` + (items.length ? items.join("\n") : "(none)");
    result = [block("Only in list A", onlyA), block("Only in list B", onlyB), block("In both lists", common)].join("\n\n");
  } else result = { "only-a": onlyA, "only-b": onlyB, common, union, different: [...onlyA, ...onlyB] }[mode].join("\n");
  return R(result, "result.txt", meta);
}

// ================================================================================================= group 3: extract
const listOpts = (o: Opts, uniqueDefault = true): [boolean, string, string] => [
  o.bool("unique", uniqueDefault), o.choice("sort", ["none", "az", "za"] as const, "none"), o.choice("listFormat", ["lines", "comma", "json"] as const, "lines"),
];
const W = "\\p{L}\\p{N}_";
const EMAIL = new RegExp(`(?<![${W}.+\\-])[${W}.+\\-]{1,64}@(?:[${W}\\-]{1,63}\\.){1,10}[A-Za-z]{2,24}(?![${W}\\-])`, "gu");

function extractEmails(o: Opts): TextOut {
  const s = textIn(o);
  const [unique, sort, fmt] = listOpts(o);
  const lower = o.bool("lowercase", false);
  const items: string[] = [];
  for (const m of s.matchAll(EMAIL)) {
    items.push(lower ? m[0].toLowerCase() : m[0]);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return listResult(items, unique, sort, fmt, "No email addresses found.");
}

const URL_RE = new RegExp(`(?<![${W}@./-])(?:(?:https?|ftps?|sftp|wss?)://|www\\.)[^\\s<>"'\`\\u200b\\u17d4\\u17d5]{2,2000}`, "giu");
const PAIRS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

function trimUrl(u: string): string {
  const count = (s: string, c: string) => s.split(c).length - 1;
  while (u) {
    const last = u[u.length - 1];
    if (".,;:!?*_~'\"’”".includes(last)) u = u.slice(0, -1);
    else if (last in PAIRS && count(u, last) > count(u, PAIRS[last])) u = u.slice(0, -1);
    else break;
  }
  return u;
}

function extractUrls(o: Opts): TextOut {
  const s = textIn(o);
  const [unique, sort, fmt] = listOpts(o);
  const www = o.bool("includeWww", true);
  const items: string[] = [];
  for (const m of s.matchAll(URL_RE)) {
    const u = trimUrl(m[0]);
    if (!www && u.toLowerCase().startsWith("www.")) continue;
    if (/^(?:[a-z]+:\/\/|www\.)$/i.test(u) || cpLen(u) < 5) continue;
    items.push(u);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return listResult(items, unique, sort, fmt, "No web addresses (URLs) found.");
}

const DG = "0-9\\u17e0-\\u17e9";
const PHONE = new RegExp(`(?<![${DG}A-Za-z_+])(?:\\+|00)?\\(?[${DG}][${DG} \\t\\xa0().\\-]{4,22}[${DG}](?![${DG}A-Za-z_])`, "gu");
const NOT_PHONE = [/^\d{4}-\d{1,2}-\d{1,2}$/, /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/, /^\d+\.\d+$/];
/** `unicodedata.digit(c)` for decimal digits of any script. */
function digitOf(c: string): number {
  const cp = c.codePointAt(0)!;
  if (cp >= 0x30 && cp <= 0x39) return cp - 0x30;
  for (let z = cp - 9; z <= cp; z++) if (/^\p{Nd}$/u.test(String.fromCodePoint(z)) && !/^\p{Nd}$/u.test(String.fromCodePoint(z - 1))) return cp - z;
  return Number(c.normalize("NFKC"));
}

function extractPhoneNumbers(o: Opts): TextOut {
  const s = textIn(o);
  const [unique, sort, fmt] = listOpts(o);
  const minDigits = o.int("minDigits", 7, 6, 15) || 7;
  const onlyIntl = o.bool("onlyInternational", false);
  const digitsOnly = o.choice("normalize", ["original", "digits"] as const, "original") === "digits";
  const items: string[] = [];
  for (const m of s.matchAll(PHONE)) {
    let raw = pyStrip(m[0]);
    raw = raw.replace(/[ .-]+$/, "");
    const d = cps(raw).filter(isDigitCh).map((c) => String(digitOf(c))).join("");
    const asciiRaw = cps(raw).map((c) => (isDigitCh(c) ? String(digitOf(c)) : c)).join("");
    if (!(d.length >= minDigits && d.length <= 15) || NOT_PHONE.some((p) => p.test(asciiRaw))) continue;
    if (onlyIntl && !(raw.startsWith("+") || raw.startsWith("00"))) continue;
    if (digitsOnly) raw = (raw.startsWith("+") ? "+" : "") + d;
    items.push(raw.replace(/\s+/gu, " "));
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return listResult(items, unique, sort, fmt, "No phone numbers found.");
}

const NUM_COMMA = new RegExp(`(?<![${W}.])[-+]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.[0-9]+)?(?![${W}])`, "gu");
const NUM_PLAIN = new RegExp(`(?<![${W}.])[-+]?[0-9]+(?:\\.[0-9]+)?(?![${W}])`, "gu");
const fmtDec = (d: InstanceType<typeof D>) => {
  const t = d.toFixed();
  return t.includes(".") ? t.replace(/0+$/, "").replace(/\.$/, "") : t;
};

function extractNumbers(o: Opts): TextOut {
  const s = textIn(o);
  const [unique, sort, fmt] = listOpts(o, false);
  const kind = o.choice("kind", ["all", "integers", "decimals"] as const, "all");
  const thousands = o.bool("thousands", true);
  const strip = o.bool("stripCommas", true);
  const stats = o.bool("stats", false);
  const items: string[] = [];
  for (const m of s.matchAll(thousands ? NUM_COMMA : NUM_PLAIN)) {
    let v = m[0];
    const isDec = v.includes(".");
    if ((kind === "integers" && isDec) || (kind === "decimals" && !isDec)) continue;
    if (strip) v = v.replace(/,/g, "");
    if (v.startsWith("+")) v = v.slice(1);
    items.push(v);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  let res = listResult(items, unique, sort, fmt, "No numbers found.");
  if (stats && items.length) {
    const vals = items.map((i) => new D(i.replace(/,/g, "")));
    const total = vals.reduce((a, b) => a.add(b), new D(0));
    const summary = {
      count: vals.length, sum: fmtDec(total), average: fmtDec(total.div(vals.length)),
      smallest: fmtDec(vals.reduce((a, b) => (b.lt(a) ? b : a))), largest: fmtDec(vals.reduce((a, b) => (b.gt(a) ? b : a))),
    };
    if (fmt === "json") res = R(dumpJson({ numbers: cleanItems(items, unique, sort), summary }, 2), "result.json", res.meta);
    else {
      const extra = ["", `Count: ${summary.count}`, `Sum: ${summary.sum}`, `Average: ${summary.average}`, `Smallest: ${summary.smallest}`, `Largest: ${summary.largest}`];
      res = R(res.text + "\n" + extra.join("\n"), "result.txt", res.meta);
    }
  }
  return res;
}

const TAG = /(?<![\p{L}\p{M}\p{N}_&#@/])([#@])([\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*(?:\.[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)*)/gu;

function extractHashtagsMentions(o: Opts): TextOut {
  const s = textIn(o);
  const [unique, sort, fmt] = listOpts(o);
  const kind = o.choice("kind", ["both", "hashtags", "mentions"] as const, "both");
  const symbol = o.bool("keepSymbol", true);
  const lower = o.bool("lowercase", false);
  const items: string[] = [];
  for (const m of s.matchAll(TAG)) {
    const sym = m[1];
    let body = m[2];
    if (sym === "#") {
      body = body.split(".")[0];
      if (!cps(body).some(isAlphaCh)) continue;
    }
    if ((sym === "#" && kind === "mentions") || (sym === "@" && kind === "hashtags")) continue;
    const v = (symbol ? sym : "") + body;
    items.push(lower ? v.toLowerCase() : v);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return listResult(items, unique, sort, fmt, "No hashtags or mentions found.");
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu;
const STOP = new Set(T.stop);
export const tokenize = (s: string) => [...s.matchAll(WORD)].map((m) => m[0]);

function pyLjust(s: string, n: number) {
  return s + " ".repeat(Math.max(0, n - cpLen(s)));
}
function pyRjust(s: string, n: number) {
  return " ".repeat(Math.max(0, n - cpLen(s))) + s;
}

function wordFrequencyCounter(o: Opts): TextOut {
  const s = textIn(o);
  const top = o.int("top", 50, 1, 1000) || 50;
  const minLen = o.int("minLength", 1, 1, 50) || 1;
  const minCount = o.int("minCount", 1, 1, 1000) || 1;
  const cs = o.bool("caseSensitive", false);
  const skipCommon = o.bool("ignoreCommon", false);
  const fmt = o.choice("format", ["table", "csv", "json"] as const, "table");
  let words = tokenize(s);
  const total = words.length;
  if (!cs) words = words.map(casefold);
  const counted = new Map<string, number>();
  for (const w of words) if (cpLen(w) >= minLen && !(skipCommon && STOP.has(casefold(w)))) counted.set(w, (counted.get(w) ?? 0) + 1);
  const unique = counted.size;
  const rows = [...counted].filter(([, c]) => c >= minCount).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, top);
  const used = [...counted.values()].reduce((a, b) => a + b, 0) || 1;
  const meta = { totalWords: total, uniqueWords: unique };
  if (!rows.length) return R("No words found.", "result.txt", meta);
  const pct = (c: number) => `${pyFixed((c * 100) / used, 2)}%`;
  if (fmt === "json") {
    const data = { totalWords: total, uniqueWords: unique, words: rows.map(([w, c], i) => ({ rank: i + 1, word: w, count: c, percent: pf(pyRound((c * 100) / used, 2)) })) };
    return R(dumpJson(data, 2), "result.json", meta);
  }
  if (fmt === "csv") {
    const lines = ["rank,word,count,percent", ...rows.map(([w, c], i) => `${i + 1},"${w.replace(/"/g, '""')}",${c},${pct(c)}`)];
    return R(lines.join("\n"), "result.csv", meta);
  }
  const ww = Math.max(4, ...rows.map(([w]) => cpLen(w)));
  const lines = [`Total words: ${total}`, `Different words: ${unique}`, "", `${pyRjust("#", 4)}  ${pyLjust("Word", ww)}  ${pyRjust("Count", 6)}  ${pyRjust("Share", 7)}`];
  rows.forEach(([w, c], i) => lines.push(`${pyRjust(String(i + 1), 4)}  ${pyLjust(w, ww)}  ${pyRjust(String(c), 6)}  ${pyRjust(pct(c), 7)}`));
  return R(lines.join("\n"), "result.txt", meta);
}

function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  w = w.replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length);
}

function fleschLabel(score: number): string {
  const table: [number, string][] = [[90, "Very easy (about 5th grade)"], [80, "Easy (6th grade)"], [70, "Fairly easy (7th grade)"], [60, "Plain English (8th-9th grade)"],
    [50, "Fairly difficult (10th-12th grade)"], [30, "Difficult (college)"], [0, "Very difficult (college graduate)"]];
  return table.find(([l]) => score >= l)?.[1] ?? "Extremely difficult";
}

const mins = (m: number) => {
  const sec = Math.trunc(pyRound(m * 60));
  return sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} sec` : `${sec} sec`;
};

function textReadabilityAnalyzer(o: Opts): TextOut {
  const s = normNl(textIn(o));
  const wpm = o.int("readingSpeed", 200, 50, 600) || 200;
  const fmt = o.choice("format", ["text", "json"] as const, "text");
  const words = tokenize(s);
  if (!words.length) throw E("MISSING_OPTION", "The text has no words to analyze.");
  const sentences = s.split(/(?<=[.!?…។៕])(?:["'”’)\]]*)\s+|\n{2,}|(?<=[។៕])/u).filter((x) => x !== undefined && new RegExp(`[${W}]`, "u").test(x));
  const nWords = words.length;
  const nSent = Math.max(1, sentences.length);
  const letters = cps(s).filter(isAlphaCh).length;
  const paragraphs = s.split(/\n\s*\n/u).filter((p) => pyStrip(p)).length;
  const latin = words.filter((w) => /[A-Za-z]/.test(w));
  const result: Record<string, unknown> = {
    words: nWords, sentences: nSent, paragraphs, characters: cpLen(s), charactersNoSpaces: cpLen(s.replace(/\s/gu, "")), letters,
    averageWordsPerSentence: pf(pyRound(nWords / nSent, 2)), averageLettersPerWord: pf(pyRound(letters / nWords, 2)),
    readingTimeMinutes: pf(pyRound(nWords / wpm, 2)), speakingTimeMinutes: pf(pyRound(nWords / 130, 2)),
  };
  let note: string | null = null;
  if (latin.length >= Math.max(1, Math.floor(nWords / 2))) {
    const syl = latin.map(syllables);
    const lw = latin.length;
    const totalSyl = syl.reduce((a, b) => a + b, 0);
    const complexWords = syl.filter((x) => x >= 3).length;
    const wps = lw / nSent;
    const spw = totalSyl / lw;
    const flesch = 206.835 - 1.015 * wps - 84.6 * spw;
    Object.assign(result, {
      syllables: totalSyl, complexWords, fleschReadingEase: pf(pyRound(flesch, 1)), fleschLevel: fleschLabel(flesch),
      fleschKincaidGrade: pf(pyRound(0.39 * wps + 11.8 * spw - 15.59, 1)), gunningFog: pf(pyRound(0.4 * (wps + (100 * complexWords) / lw), 1)),
      smogIndex: pf(pyRound(1.043 * Math.sqrt((complexWords * 30) / nSent) + 3.1291, 1)),
      colemanLiau: pf(pyRound(0.0588 * ((letters * 100) / nWords) - 0.296 * ((nSent * 100) / nWords) - 15.8, 1)),
      automatedReadabilityIndex: pf(pyRound(4.71 * (letters / nWords) + 0.5 * wps - 21.43, 1)),
    });
    if (nSent < 30) note = "SMOG is most reliable with 30 sentences or more.";
  } else note = "Reading scores are designed for English text, so only the counts are shown for this text.";
  if (note) result.note = note;
  const meta = { words: nWords, sentences: nSent };
  if (fmt === "json") return R(dumpJson(result, 2), "result.json", meta);
  const v = (k: string) => {
    const x = result[k];
    return x instanceof PyFloat ? pyFloatRepr(x.v) : String(x);
  };
  const lines = ["COUNTS", `  Words: ${nWords}`, `  Sentences: ${nSent}`, `  Paragraphs: ${paragraphs}`, `  Characters: ${result.characters} (${result.charactersNoSpaces} without spaces)`,
    `  Average words per sentence: ${v("averageWordsPerSentence")}`, `  Average letters per word: ${v("averageLettersPerWord")}`,
    `  Reading time: ${mins(pyRound(nWords / wpm, 2))} at ${wpm} words per minute`, `  Speaking time: ${mins(pyRound(nWords / 130, 2))} at 130 words per minute`];
  if ("fleschReadingEase" in result) {
    lines.push("", "READABILITY (English)", `  Flesch Reading Ease: ${v("fleschReadingEase")} - ${result.fleschLevel}`, `  Flesch-Kincaid Grade: ${v("fleschKincaidGrade")}`,
      `  Gunning Fog: ${v("gunningFog")}`, `  SMOG Index: ${v("smogIndex")}`, `  Coleman-Liau Index: ${v("colemanLiau")}`,
      `  Automated Readability Index: ${v("automatedReadabilityIndex")}`, `  Syllables: ${result.syllables}   Complex words (3+ syllables): ${result.complexWords}`);
  }
  if (note) lines.push("", "Note: " + note);
  return R(lines.join("\n"), "result.txt", meta);
}

// ================================================================================================= group 4: transform
function textRepeater(o: Opts): TextOut {
  const s = textIn(o, "input", true, MAX_SMALL_CHARS);
  const c = o.int("count", 3, 1, 10_000);
  const count = c === null ? 3 : c;
  const kind = o.choice("separator", ["newline", "space", "comma", "none", "custom"] as const, "newline");
  let sep = ({ newline: "\n", space: " ", comma: ", ", none: "" } as Record<string, string>)[kind];
  if (sep === undefined) sep = (o.str("custom", null, true, null, 100) || "").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
  const size = cpLen(s) * count + cpLen(sep) * (count - 1);
  if (size > 1_000_000) throw E("OUTPUT_TOO_LARGE", `The result would have ${commaNum(size)} characters. The limit is ${commaNum(1_000_000)}. Use a shorter text or a smaller number.`);
  return R(Array(count).fill(s).join(sep), "result.txt", { repeats: count, characters: size });
}

const STYLE_NAMES = [...Object.keys(T.styles), ...Object.keys(T.combining)];

function fancy(text: string, style: string): string {
  if (style in T.combining) {
    const mark = T.combining[style][1];
    return graphemes(text).map((g) => (/^\s+$/u.test(g) ? g : g + mark)).join("");
  }
  const table = T.styles[style][1];
  return cps(text).map((c) => table[c] ?? c).join("");
}
const styleLabel = (style: string) => (T.styles[style] ?? T.combining[style])[0];

function fancyUnicodeText(o: Opts): TextOut {
  const s = textIn(o, "input", true, MAX_SMALL_CHARS);
  const style = o.choice("style", ["all", ...STYLE_NAMES], "all");
  if (style === "all") {
    const out = STYLE_NAMES.map((n) => `${styleLabel(n)}: ${fancy(s, n)}`);
    return R(out.join("\n"), "result.txt", { styles: out.length });
  }
  return R(fancy(s, style), "result.txt", { style });
}

const FLIP: Record<string, string> = {};
for (const [a, b] of T.flipPairs) [FLIP[a], FLIP[b]] = [b, a];

function upsideDownText(o: Opts): TextOut {
  const s = normNl(textIn(o, "input", true, MAX_SMALL_CHARS * 5));
  const flipped = cps(s).map((c) => FLIP[c] ?? c);
  const result = o.bool("reverse", true) ? flipped.join("").split("\n").map((ln) => graphemes(ln).reverse().join("")).join("\n") : flipped.join("");
  return R(result, "result.txt", { characters: cpLen(s) });
}

const MORSE_REV = Object.fromEntries(Object.entries(T.morse).map(([k, v]) => [v, k]));
const MORSE_CHARS = new Set(".-_/|•·−–— \t\n\r");
const MORSE_FIX: Record<string, string> = { "•": ".", "·": ".", "−": "-", "–": "-", "—": "-", _: "-" };
const SMART: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"' };
const uniqOrder = (xs: string[]) => [...new Set(xs)];

function morseCodeConverter(o: Opts): TextOut {
  let s = normNl(textIn(o, "input", true, MAX_SMALL_CHARS * 5));
  let direction = o.choice("direction", ["auto", "encode", "decode"] as const, "auto");
  const strict = o.choice("unknown", ["skip", "error"] as const, "skip") === "error";
  if (direction === "auto") direction = cps(s).every((c) => MORSE_CHARS.has(c)) && /[.\-_•·−–—]/.test(s) ? "decode" : "encode";
  const skipped: string[] = [];
  const outLines: string[] = [];
  if (direction === "encode") {
    s = cps(s).map((c) => SMART[c] ?? c).join("").normalize("NFKD").toUpperCase();
    s = cps(s).filter((c) => !/^\p{M}$/u.test(c) || !combining(c)).join("");
    for (const line of s.split("\n")) {
      const words: string[] = [];
      for (const word of pySplit(line)) {
        const codes: string[] = [];
        for (const ch of cps(word)) {
          const code = T.morse[ch];
          if (code === undefined) skipped.push(ch);
          else codes.push(code);
        }
        if (codes.length) words.push(codes.join(" "));
      }
      outLines.push(words.join(" / "));
    }
  } else {
    for (const line of s.split("\n")) {
      const words: string[] = [];
      for (const chunk of cps(line).map((c) => MORSE_FIX[c] ?? c).join("").split(/\s*[/|]\s*|[ \t]{3,}/u)) {
        const letters: string[] = [];
        for (const code of pySplit(chunk)) {
          const ch = MORSE_REV[code];
          if (ch === undefined) skipped.push(code);
          else letters.push(ch);
        }
        if (letters.length) words.push(letters.join(""));
      }
      outLines.push(words.join(" "));
    }
  }
  if (skipped.length && strict) throw E("UNSUPPORTED_INPUT", "These cannot be converted: " + cps(uniqOrder(skipped).join(" ")).slice(0, 200).join(""));
  return R(outLines.join("\n"), "result.txt", {
    direction, skipped: direction === "encode" ? cps(uniqOrder(skipped).join("")).slice(0, 100).join("") : cps(uniqOrder(skipped).join(" ")).slice(0, 100).join(""),
  });
}

/** `unicodedata.combining(c) != 0`: nonspacing marks with a non-zero combining class (Khmer / Thai vowel signs have class 0; the Khmer coeng has 9). */
function combining(c: string): boolean {
  const cp = c.codePointAt(0)!;
  if (cp === 0x17d2 || cp === 0x0e38 || cp === 0x0e39 || cp === 0x0e3a || (cp >= 0x0e48 && cp <= 0x0e4b)) return true;
  if ((cp >= 0x0e00 && cp <= 0x0e7f) || (cp >= 0x1780 && cp <= 0x17ff)) return false;
  return /^\p{Mn}$/u.test(c);
}

const UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LO = "abcdefghijklmnopqrstuvwxyz";

function shiftTable(k: number): Record<string, string> {
  k = ((k % 26) + 26) % 26;
  const to = UP.slice(k) + UP.slice(0, k) + LO.slice(k) + LO.slice(0, k);
  return Object.fromEntries([...(UP + LO)].map((c, i) => [c, to[i]]));
}
const ROT5 = Object.fromEntries([..."0123456789"].map((c, i) => [c, "5678901234"[i]]));
const ROT47 = (() => {
  const chars = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join("");
  const to = chars.slice(47) + chars.slice(0, 47);
  return Object.fromEntries([...chars].map((c, i) => [c, to[i]]));
})();
const translate = (s: string, t: Record<string, string>) => cps(s).map((c) => t[c] ?? c).join("");

function rot13CaesarCipher(o: Opts): TextOut {
  const s = textIn(o);
  const cipher = o.choice("cipher", ["rot13", "caesar", "rot5", "rot18", "rot47"] as const, "rot13");
  if (cipher === "rot13") return R(translate(s, shiftTable(13)), "result.txt", { cipher });
  if (cipher === "rot5") return R(translate(s, ROT5), "result.txt", { cipher });
  if (cipher === "rot18") return R(translate(translate(s, shiftTable(13)), ROT5), "result.txt", { cipher });
  if (cipher === "rot47") return R(translate(s, ROT47), "result.txt", { cipher });
  if (o.bool("bruteForce", false)) {
    if (s.length > MAX_SMALL_CHARS) throw E("INVALID_OPTION", `Try all shifts accepts up to ${commaNum(MAX_SMALL_CHARS)} characters.`);
    const out = Array.from({ length: 25 }, (_, i) => `Shift ${String(i + 1).padStart(2, " ")}: ${translate(s, shiftTable(-(i + 1)))}`);
    return R(out.join("\n"), "result.txt", { cipher: "caesar-all" });
  }
  let shift = o.int("shift", 3, 1, 25) || 3;
  if (o.choice("direction", ["encode", "decode"] as const, "encode") === "decode") shift = -shift;
  return R(translate(s, shiftTable(shift)), "result.txt", { cipher, shift });
}

function natoPhoneticConverter(o: Opts): TextOut {
  let s = normNl(textIn(o, "input", true, MAX_SMALL_CHARS * 5));
  const direction = o.choice("direction", ["encode", "decode"] as const, "encode");
  const strict = o.choice("unknown", ["skip", "error"] as const, "skip") === "error";
  const skipped: string[] = [];
  const outLines: string[] = [];
  if (direction === "encode") {
    const icao = o.choice("spelling", ["common", "icao"] as const, "common") === "icao";
    const letters = icao ? T.natoIcao : T.natoCommon;
    const digits = icao ? T.digitsIcao : T.digitsPlain;
    const kase = o.choice("case", ["capitalized", "upper", "lower"] as const, "capitalized");
    const conv = (w: string) => (kase === "upper" ? w.toUpperCase() : kase === "lower" ? w.toLowerCase() : w);
    s = cps(s.normalize("NFKD")).filter((c) => !combining(c)).join("");
    for (const line of s.split("\n")) {
      const words: string[] = [];
      for (const word of pySplit(line)) {
        const parts: string[] = [];
        for (const ch of cps(word)) {
          const u = ch.toUpperCase();
          if (u.length === 1 && u >= "A" && u <= "Z") parts.push(conv(letters[u.charCodeAt(0) - 65]));
          else if ("0123456789".includes(ch)) parts.push(conv(digits[Number(ch)]));
          else skipped.push(ch);
        }
        if (parts.length) words.push(parts.join(" "));
      }
      outLines.push(words.join(" / "));
    }
  } else {
    for (const line of s.split("\n")) {
      const words: string[] = [];
      for (const chunk of line.split(/\s*[/|,]\s*/u)) {
        const out: string[] = [];
        for (const tok of pySplit(chunk)) {
          const ch = T.natoRev[tok.toLowerCase().replace(/-/g, "")];
          if (ch === undefined) skipped.push(tok);
          else out.push(ch);
        }
        if (out.length) words.push(out.join(""));
      }
      outLines.push(words.join(" "));
    }
  }
  if (skipped.length && strict) throw E("UNSUPPORTED_INPUT", "These cannot be converted: " + cps(uniqOrder(skipped).join(" ")).slice(0, 200).join(""));
  return R(outLines.join("\n"), "result.txt", { direction, skipped: skipped.length });
}

function randomTextPicker(o: Opts): TextOut {
  const items = splitLines(textIn(o, "input", true, MAX_INPUT_CHARS, "a list (one item per line)")).map((l) => pyStrip(l)).filter(Boolean);
  if (!items.length) throw E("MISSING_OPTION", "Paste a list with one item on each line.");
  const count = o.int("count", 1, 1, 1000) || 1;
  const unique = o.bool("unique", true);
  if (unique && count > items.length) {
    throw E("INVALID_OPTION", `You asked for ${count} different items, but the list has only ${items.length}. Lower the number or switch off 'No repeats'.`);
  }
  const seed = o.str("seed", null, false, null, 200);
  const rng = makeRng(seed || null);
  const picked = unique ? rng.sample(items, count) : Array.from({ length: count }, () => rng.choice(items));
  return R(picked.join("\n"), "result.txt", { picked: count, from: items.length, seeded: !!seed });
}

const tool = (fn: (o: Opts) => TextOut): ReportEngine => ({ options }) => fn(new Opts(options));

export const TEXT_ENGINES: Record<string, ReportEngine> = {
  "remove-extra-spaces": tool(removeExtraSpaces),
  "remove-line-breaks": tool(removeLineBreaks),
  "add-line-breaks": tool(addLineBreaks),
  "remove-empty-lines": tool(removeEmptyLines),
  "strip-punctuation-symbols": tool(stripPunctuationSymbols),
  "normalize-unicode-text": tool(normalizeUnicodeText),
  "find-and-replace-text": tool(findAndReplaceText),
  "indent-unindent-text": tool(indentUnindentText),
  "reverse-text": tool(reverseText),
  "shuffle-lines": tool(shuffleLines),
  "add-line-numbers": tool(addLineNumbers),
  "add-prefix-suffix-lines": tool(addPrefixSuffixLines),
  "filter-lines": tool(filterLines),
  "extract-column-from-text": tool(extractColumnFromText),
  "join-split-text": tool(joinSplitText),
  "compare-lists": tool(compareLists),
  "extract-emails": tool(extractEmails),
  "extract-urls": tool(extractUrls),
  "extract-phone-numbers": tool(extractPhoneNumbers),
  "extract-numbers": tool(extractNumbers),
  "extract-hashtags-mentions": tool(extractHashtagsMentions),
  "word-frequency-counter": tool(wordFrequencyCounter),
  "text-readability-analyzer": tool(textReadabilityAnalyzer),
  "text-repeater": tool(textRepeater),
  "fancy-unicode-text": tool(fancyUnicodeText),
  "upside-down-text": tool(upsideDownText),
  "morse-code-converter": tool(morseCodeConverter),
  "rot13-caesar-cipher": tool(rot13CaesarCipher),
  "nato-phonetic-converter": tool(natoPhoneticConverter),
  "random-text-picker": tool(randomTextPicker),
};
