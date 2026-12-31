/* Text Tools (30), ported from text_clean / text_lines / text_extract / text_transform (+ text_common). */
import { ClientToolError, type ReportData, type ReportEngine, type TextOut } from "../shared/report";
import { Opts, R, MAX_INPUT_CHARS, dumpJson, textIn } from "../shared/opts";
import { commaNum, pf, pyFixed, pyRound } from "../shared/py";
import { casefold, cpLen, pyExpand, pyLstrip, pyRegex, pyStrip } from "../shared/pytext";
import DATA from "./text-data.json";
import { runtimeT } from "@/i18n/runtime";
import { shownWidth, tx, khActive } from "./kh";

const T = DATA as unknown as { stop: string[] };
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
  if (pattern.length > MAX_REGEX_PATTERN)
    throw E("PATTERN_TOO_LONG", runtimeT("engineErrors.text.thePatternIsLongerThanCharacters", { MAX_REGEX_PATTERN }));
  let re: RegExp;
  try {
    re = pyRegex(pattern, opts);
  } catch (e) {
    throw E(
      "INVALID_REGEX",
      `Invalid regular expression: ${e instanceof Error ? e.message.replace(/^Invalid regular expression: /, "") : "error"}.`,
    );
  }
  const groups = (new RegExp(`${re.source}|`, re.flags).exec("")?.length ?? 1) - 1;
  if (groups > 50) throw E("PATTERN_TOO_COMPLEX", runtimeT("engineErrors.text.thePatternHasMoreThan50"));
  return re;
}

function checkRegexSubject(s: string) {
  if (s.length > MAX_REGEX_SUBJECT) {
    throw E(
      "REGEX_INPUT_TOO_LONG",
      runtimeT("engineErrors.text.regularExpressionModeAcceptsUpTo", { commaNum: commaNum(MAX_REGEX_SUBJECT) }),
    );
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
  let s = textIn(o, "input", true, MAX_INPUT_CHARS, tx("some text"));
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
  const one = (block: string) =>
    block
      .split("\n")
      .map((p) => (trim ? pyStrip(p) : p))
      .filter((p) => pyStrip(p))
      .join(rep);
  let result: string;
  if (o.bool("keepParagraphs", false))
    result = s
      .split(/\n[ \t]*\n+/)
      .map(one)
      .filter(Boolean)
      .join("\n\n");
  else result = one(s);
  const count = (x: string) => x.split("\n").length - 1;
  return R(result, "result.txt", { lineBreaksRemoved: count(s) - count(result) });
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

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

function findAndReplaceText(o: Opts): TextOut {
  const s = textIn(o, "input", true, MAX_INPUT_CHARS, tx("some text"));
  const find = o.str("find", null, true, null, 1001) || "";
  if (find.length > 1000) throw E("PATTERN_TOO_LONG", runtimeT("engineErrors.text.theTextToFindIsLonger"));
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
        throw E("INVALID_REPLACEMENT", runtimeT("engineErrors.text.theReplacementRefersToAGroup"));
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
    if (size > MAX_RESULT_CHARS) throw E("RESULT_TOO_LARGE", runtimeT("engineErrors.text.theResultWouldBeTooLarge"));
    pos = m.index + m[0].length;
    count += 1;
    if (limit && count >= limit) break;
  }
  out.push(s.slice(pos));
  return R(out.join(""), "result.txt", { replacements: count });
}

// ================================================================================================= group 2: lines

function compareLists(o: Opts): TextOut {
  const aText = textIn(o, "input", true, MAX_INPUT_CHARS, tx("List A"));
  const bText = textIn(o, "listB", true, MAX_INPUT_CHARS, tx("List B"));
  if (aText.length + bText.length > MAX_INPUT_CHARS) throw E("INVALID_OPTION", runtimeT("engineErrors.text.theTwoListsTogetherAreToo"));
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
    const block = (title: string, items: string[]) => `${title} (${items.length}):\n` + (items.length ? items.join("\n") : tx("(none)"));
    result = [block(tx("Only in list A"), onlyA), block(tx("Only in list B"), onlyB), block(tx("In both lists"), common)].join("\n\n");
  } else result = { "only-a": onlyA, "only-b": onlyB, common, union, different: [...onlyA, ...onlyB] }[mode].join("\n");
  return R(result, "result.txt", meta);
}

// ================================================================================================= group 3: extract
const listOpts = (o: Opts, uniqueDefault = true): [boolean, string, string] => [
  o.bool("unique", uniqueDefault),
  o.choice("sort", ["none", "az", "za"] as const, "none"),
  o.choice("listFormat", ["lines", "comma", "json"] as const, "lines"),
];
const W = "\\p{L}\\p{N}_";
const EMAIL = new RegExp(`(?<![${W}.+\\-])[${W}.+\\-]{1,64}@(?:[${W}\\-]{1,63}\\.){1,10}[A-Za-z]{2,24}(?![${W}\\-])`, "gu");

function extractEmails(o: Opts): TextOut {
  const s = textIn(o, "input", true, MAX_INPUT_CHARS, tx("some text"));
  const [unique, sort, fmt] = listOpts(o);
  const lower = o.bool("lowercase", false);
  const items: string[] = [];
  for (const m of s.matchAll(EMAIL)) {
    items.push(lower ? m[0].toLowerCase() : m[0]);
    if (items.length >= MAX_LIST_ITEMS) break;
  }
  return listResult(items, unique, sort, fmt, tx("No email addresses found."));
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
  const s = textIn(o, "input", true, MAX_INPUT_CHARS, tx("some text"));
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
  return listResult(items, unique, sort, fmt, tx("No web addresses (URLs) found."));
}

/** `unicodedata.digit(c)` for decimal digits of any script. */

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
const STOP = new Set(T.stop);
export const tokenize = (s: string) => [...s.matchAll(WORD)].map((m) => m[0]);

function pyLjust(s: string, n: number) {
  return s + " ".repeat(Math.max(0, n - cpLen(s)));
}
function pyRjust(s: string, n: number) {
  return " ".repeat(Math.max(0, n - cpLen(s))) + s;
}

export interface WordFrequencyRow {
  rank: number;
  word: string;
  count: number;
  percent: number;
}

function wordFrequencyCounter(o: Opts): TextOut {
  const s = textIn(o, "input", true, MAX_INPUT_CHARS, tx("some text"));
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
  const rows = [...counted]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, top);
  const used = [...counted.values()].reduce((a, b) => a + b, 0) || 1;
  const meta = { totalWords: total, uniqueWords: unique };
  if (!rows.length) return R(tx("No words found."), "result.txt", fmt === "table" ? { ...meta, words: [] } : meta);
  const pct = (c: number) => `${pyFixed((c * 100) / used, 2)}%`;
  const wordsForReport = (): WordFrequencyRow[] =>
    rows.map(([word, count], i) => ({ rank: i + 1, word, count, percent: pyRound((count * 100) / used, 2) }));
  if (fmt === "json") {
    const words = wordsForReport().map((row) => ({ ...row, percent: pf(row.percent) }));
    return R(dumpJson({ ...meta, words }, 2), "result.json", meta);
  }
  if (fmt === "csv") {
    const lines = ["rank,word,count,percent", ...rows.map(([w, c], i) => `${i + 1},"${w.replace(/"/g, '""')}",${c},${pct(c)}`)];
    return R(lines.join("\n"), "result.csv", meta);
  }
  // Khmer headings carry combining marks that take no column: pad by what is shown (English: same as pyLjust/pyRjust)
  const pad = (s: string, n: number) => (khActive() ? s + " ".repeat(Math.max(0, n - shownWidth(s))) : pyLjust(s, n));
  const padL = (s: string, n: number) => (khActive() ? " ".repeat(Math.max(0, n - shownWidth(s))) + s : pyRjust(s, n));
  const ww = Math.max(4, ...rows.map(([w]) => cpLen(w)));
  const lines = [
    `${tx("Total words")}: ${total}`,
    `${tx("Different words")}: ${unique}`,
    "",
    `${pyRjust("#", 4)}  ${pad(tx("Word"), ww)}  ${padL(tx("Count"), 6)}  ${padL(tx("Share"), 7)}`,
  ];
  rows.forEach(([w, c], i) =>
    lines.push(`${pyRjust(String(i + 1), 4)}  ${pyLjust(w, ww)}  ${pyRjust(String(c), 6)}  ${pyRjust(pct(c), 7)}`),
  );
  return R(lines.join("\n"), "result.txt", { ...meta, words: wordsForReport() });
}

const tool =
  (fn: (o: Opts) => TextOut): ReportEngine =>
  ({ options }) =>
    fn(new Opts(options));

export const TEXT_ENGINES: Record<string, ReportEngine> = {
  "remove-extra-spaces": tool(removeExtraSpaces),
  "remove-line-breaks": tool(removeLineBreaks),
  "remove-empty-lines": tool(removeEmptyLines),
  "find-and-replace-text": tool(findAndReplaceText),
  "compare-lists": tool(compareLists),
  "extract-emails": tool(extractEmails),
  "extract-urls": tool(extractUrls),
  "word-frequency-counter": tool(wordFrequencyCounter),
};
