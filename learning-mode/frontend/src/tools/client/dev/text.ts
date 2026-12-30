/* Developer Tools - regex, diff, code and text utilities (12 tools), ported from dev_text.py. */
import { ClientToolError, type TextOut } from "../shared/report";
import { Opts, R, dumpJson } from "../shared/opts";
import { khActive, khPhrase, textIn, tx, MONTHS_KH, WEEKDAYS_KH } from "./kh";
import { PyFloat, pf, pyRound } from "../shared/py";
import { PyDict, isDict, loadJson, type PyVal } from "../shared/pyjson";
import { makeRng, type Rng } from "../shared/py-random";
import { SequenceMatcher } from "../shared/difflib";
import { cpLen, cps, csvRow, pyExpand, pyRegex, pySplit, pyStrip } from "../shared/pytext";
import { b64encode } from "./encoding";
import LATIN1 from "./latin1-names.json";
import { runtimeT } from "@/i18n/runtime";
import { RegexTimeout, scanRegex } from "./regex-guard";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const linesOf = (t: string) => t.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
const NESTED_QUANT = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)/;

// ------------------------------------------------------------------------------------------------- regex tester
function normalizeReplacementTemplate(tpl: string): string {
  let out = "";
  for (let i = 0; i < tpl.length;) {
    const c = tpl[i];
    if (c === "\\" && i + 1 < tpl.length) {
      out += c + tpl[i + 1];
      i += 2;
      continue;
    }
    if (c === "$" && i + 1 < tpl.length) {
      const n = tpl[i + 1];
      if (n === "$") {
        out += "$";
        i += 2;
        continue;
      }
      if (n === "&") {
        out += "\\g<0>";
        i += 2;
        continue;
      }
      const namedMatch = /^<([A-Za-z_][A-Za-z0-9_]*)>/.exec(tpl.slice(i + 1));
      if (namedMatch) {
        out += `\\g<${namedMatch[1]}>`;
        i += 1 + namedMatch[0].length;
        continue;
      }
      const numMatch = /^\d{1,2}/.exec(tpl.slice(i + 1));
      if (numMatch) {
        out += `\\g<${numMatch[0]}>`;
        i += 1 + numMatch[0].length;
        continue;
      }
    }
    out += c;
    i += 1;
  }
  return out;
}

async function regexTester(o: Opts): Promise<TextOut> {
  const pattern = o.str("pattern", null, true, null, 1001) || "";
  if (pattern.length > 1000) throw E("PATTERN_TOO_LONG", runtimeT("engineErrors.dev.thePatternIsLongerThan1000"));
  const subject = o.str("input", "", false, null, 200_000) || "";
  const globalMatch = o.bool("global", true);
  const ic = o.bool("ignoreCase", false);
  const ml = o.bool("multiline", true);
  const dot = o.bool("dotAll", false);
  const maxMatches = o.int("maxMatches", 500, 1, 5000) || 500;
  const warnings: string[] = [];
  if (NESTED_QUANT.test(pattern)) {
    warnings.push(runtimeT("engineErrors.dev.thisPatternHasAQuantifiedGroup"));
  }
  let re: RegExp;
  try {
    re = pyRegex(pattern, { ignoreCase: ic, multiline: ml, dotall: dot });
  } catch (e) {
    throw E(
      "INVALID_REGEX",
      `Invalid regular expression: ${e instanceof Error ? e.message.replace(/^Invalid regular expression: /, "") : "error"}.`,
    );
  }
  const groupCount = (new RegExp(`${re.source}|`, re.flags).exec("")?.length ?? 1) - 1;
  if (groupCount > 50) throw E("PATTERN_TOO_COMPLEX", runtimeT("engineErrors.dev.thePatternHasMoreThan50"));
  const named = /\(\?<[A-Za-z_]/.test(re.source);
  const cpIndex = (i: number) => cpLen(subject.slice(0, i));
  const matches: PyVal[] = [];
  let scan: Awaited<ReturnType<typeof scanRegex>>;
  try {
    scan = await scanRegex(re, subject, globalMatch, maxMatches, 50_000);
  } catch (e) {
    if (e instanceof RegexTimeout) throw E("REGEX_TIMEOUT", runtimeT("engineErrors.dev.thePatternTookTooLong"));
    throw e;
  }
  const total = scan.total;
  for (const hit of scan.hits) {
    matches.push(
      new PyDict([
        ["index", cpIndex(hit.index)],
        ["end", cpIndex(hit.index + hit.text.length)],
        ["match", hit.text],
        ["groups", groupCount ? hit.groups : []],
        ["named", named && hit.named ? new PyDict(hit.named) : new PyDict()],
      ] as [string, PyVal][]),
    );
  }
  if (scan.capped) warnings.push(runtimeT("engineErrors.dev.stoppedCountingAfter50000Matches"));
  let replaced: string | null = null;
  const repl = o.str("replacement", null, false, null, 5000);
  if (repl !== null) {
    try {
      const normRepl = normalizeReplacementTemplate(repl);
      const replaceRe = globalMatch ? re : new RegExp(re.source, re.flags.replace(/g/g, ""));
      replaceRe.lastIndex = 0;
      replaced = subject
        .replace(replaceRe, (...args) => {
          const groups = args.filter((a) => typeof a === "string" || a === undefined).slice(0, groupCount + 1) as string[];
          const fake = Object.assign([...groups], {
            index: 0,
            input: subject,
            groups: typeof args[args.length - 1] === "object" ? args[args.length - 1] : undefined,
          }) as unknown as RegExpExecArray;
          return pyExpand(normRepl, fake);
        })
        .slice(0, 400_000);
    } catch {
      throw E("INVALID_REPLACEMENT", runtimeT("engineErrors.dev.theReplacementTextRefersToA"));
    }
  }
  const report = new PyDict([
    ["valid", true],
    ["pattern", pattern],
    ["flags", [ic && "i", ml && "m", dot && "s"].filter(Boolean) as string[]],
    ["matchCount", total],
    ["matches", matches],
  ] as [string, PyVal][]);
  if (total > matches.length)
    report.set(
      "note",
      khActive() ? khPhrase.matchesShown(matches.length, total) : `Showing the first ${matches.length} of ${total} matches.`,
    );
  if (replaced !== null) report.set("replaced", replaced);
  if (warnings.length) report.set("warnings", warnings);
  return R(dumpJson(report) + "\n", "regex-result.json", { matches: total });
}

// ------------------------------------------------------------------------------------------------- diffs
const key = (line: string, ws: boolean, kase: boolean, trim: boolean) => {
  if (ws) line = pySplit(line).join(" ");
  else if (trim) line = line.trim();
  return kase ? line.toLowerCase() : line;
};

function textDiffChecker(o: Opts): TextOut {
  const a = textIn(o, "original", false, undefined, "the original text");
  const b = textIn(o, "modified", false, undefined, "the changed text");
  if (!a.trim() && !b.trim()) throw E("MISSING_OPTION", runtimeT("engineErrors.dev.pasteTheOriginalAndTheChanged"));
  let [la, lb] = [linesOf(a), linesOf(b)];
  if (la.length > 10_000 || lb.length > 10_000) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.eachTextCanHaveAtMost"));
  const ws = o.bool("ignoreWhitespace", false);
  const kase = o.bool("ignoreCase", false);
  const trim = o.bool("trimLines", false);
  const skipBlank = o.bool("ignoreBlankLines", false);
  if (skipBlank) {
    la = la.filter((x) => x.trim().length > 0);
    lb = lb.filter((x) => x.trim().length > 0);
  }
  const ctx = o.int("contextLines", 3, 0, 50) || 0;
  const sm = new SequenceMatcher(
    la.map((x) => key(x, ws, kase, trim)),
    lb.map((x) => key(x, ws, kase, trim)),
    la.length + lb.length > 4000,
  );
  const out = ["--- original", "+++ modified"];
  let added = 0;
  let removed = 0;
  for (const group of sm.getGroupedOpcodes(ctx)) {
    const [i1, i2, j1, j2] = [group[0][1], group[group.length - 1][2], group[0][3], group[group.length - 1][4]];
    out.push(`@@ -${i1 + 1},${i2 - i1} +${j1 + 1},${j2 - j1} @@`);
    for (const [tag, a1, a2, b1, b2] of group) {
      if (tag === "equal") {
        out.push(...la.slice(a1, a2).map((x) => " " + x));
        continue;
      }
      if (tag === "replace" || tag === "delete") {
        out.push(...la.slice(a1, a2).map((x) => "-" + x));
        removed += a2 - a1;
      }
      if (tag === "replace" || tag === "insert") {
        out.push(...lb.slice(b1, b2).map((x) => "+" + x));
        added += b2 - b1;
      }
    }
  }
  if (!added && !removed) return R("No differences found.\n", "diff.diff", { identical: true, added: 0, removed: 0 });
  return R(out.join("\n") + "\n", "diff.diff", { identical: false, added, removed });
}

const kind = (v: PyVal) =>
  typeof v === "boolean"
    ? "bool"
    : typeof v === "number" || typeof v === "bigint" || v instanceof PyFloat
      ? "number"
      : typeof v === "string"
        ? "string"
        : Array.isArray(v)
          ? "array"
          : isDict(v)
            ? "object"
            : "null";
const jpath = (base: string, k: string | number) =>
  typeof k === "number" ? `${base}[${k}]` : /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? `${base}.${k}` : `${base}[${dumpJson(k, null)}]`;
const numVal = (v: PyVal) => (v instanceof PyFloat ? v.v : Number(v));
function pyEq(a: PyVal, b: PyVal): boolean {
  if (kind(a) === "number" && kind(b) === "number") return numVal(a) === numVal(b);
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return a === b;
  return dumpJson(a, null, true) === dumpJson(b, null, true);
}

function diff(a: PyVal, b: PyVal, path: string, out: PyDict[], unordered: boolean, depth = 0) {
  if (out.length >= 2000) return;
  if (depth > 100) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theJsonIsNestedTooDeeply"));
  const [ka, kb] = [kind(a), kind(b)];
  const ch = (entries: [string, PyVal][]) => out.push(new PyDict(entries));
  if (ka !== kb)
    ch([
      ["path", path],
      ["type", "changed"],
      ["before", a],
      ["after", b],
    ]);
  else if (ka === "object") {
    const [da, db] = [a as PyDict, b as PyDict];
    for (const [k, v] of da) {
      if (!db.has(k))
        ch([
          ["path", jpath(path, k)],
          ["type", "removed"],
          ["before", v],
        ]);
      else diff(v, db.get(k)!, jpath(path, k), out, unordered, depth + 1);
    }
    for (const [k, v] of db)
      if (!da.has(k))
        ch([
          ["path", jpath(path, k)],
          ["type", "added"],
          ["after", v],
        ]);
  } else if (ka === "array") {
    const [aa, bb] = [a as PyVal[], b as PyVal[]];
    if (unordered) {
      const canon = (x: PyVal) => dumpJson(x, null, true);
      const count = (xs: PyVal[]) =>
        xs.reduce<Map<string, number>>((m, x) => m.set(canon(x), (m.get(canon(x)) ?? 0) + 1), new Map<string, number>());
      const [ca, cb] = [count(aa), count(bb)];
      const rem = new Map([...ca].map(([k, v]) => [k, v - (cb.get(k) ?? 0)]));
      const add = new Map([...cb].map(([k, v]) => [k, v - (ca.get(k) ?? 0)]));
      for (const x of aa) {
        const k = canon(x);
        if ((rem.get(k) ?? 0) > 0) {
          rem.set(k, rem.get(k)! - 1);
          ch([
            ["path", path],
            ["type", "removed"],
            ["before", x],
          ]);
        }
      }
      for (const x of bb) {
        const k = canon(x);
        if ((add.get(k) ?? 0) > 0) {
          add.set(k, add.get(k)! - 1);
          ch([
            ["path", path],
            ["type", "added"],
            ["after", x],
          ]);
        }
      }
      return;
    }
    for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
      if (i >= bb.length)
        ch([
          ["path", jpath(path, i)],
          ["type", "removed"],
          ["before", aa[i]],
        ]);
      else if (i >= aa.length)
        ch([
          ["path", jpath(path, i)],
          ["type", "added"],
          ["after", bb[i]],
        ]);
      else diff(aa[i], bb[i], jpath(path, i), out, unordered, depth + 1);
    }
  } else if (!pyEq(a, b))
    ch([
      ["path", path],
      ["type", "changed"],
      ["before", a],
      ["after", b],
    ]);
}

function jsonDiffChecker(o: Opts): TextOut {
  const a = loadJson(textIn(o, "original", true, undefined, "the original JSON"), "original JSON");
  const b = loadJson(textIn(o, "modified", true, undefined, "the changed JSON"), "changed JSON");
  const changes: PyDict[] = [];
  diff(a, b, "$", changes, o.bool("ignoreArrayOrder", false));
  const summary = new PyDict((["added", "removed", "changed"] as const).map((t) => [t, changes.filter((c) => c.get("type") === t).length]));
  const report = new PyDict([
    ["identical", !changes.length],
    ["summary", summary],
    ["changes", changes],
  ] as [string, PyVal][]);
  if (changes.length >= 2000) report.set("note", tx("Only the first 2000 differences are listed."));
  return R(dumpJson(report) + "\n", "json-diff.json", {
    identical: !changes.length,
    added: summary.get("added") as number,
    removed: summary.get("removed") as number,
    changed: summary.get("changed") as number,
  });
}

// ------------------------------------------------------------------------------------------------- case / slug
function splitWords(s: string): string[] {
  s = s.replace(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})/gu, " ");
  s = s.replace(/(?<=\p{Lu})(?=\p{Lu}\p{Ll})/gu, " ");
  return s.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
}

function convertCase(s: string, style: string): string {
  if (style === "upper") return s.toUpperCase();
  if (style === "lower") return s.toLowerCase();
  const w = splitWords(s);
  if (!w.length) return "";
  const lw = w.map((x) => x.toLowerCase());
  const cap = (x: string) => {
    const c = cps(x);
    return (c[0] ?? "").toUpperCase() + c.slice(1).join("");
  };
  const map: Record<string, () => string> = {
    camel: () => lw[0] + lw.slice(1).map(cap).join(""),
    pascal: () => lw.map(cap).join(""),
    snake: () => lw.join("_"),
    kebab: () => lw.join("-"),
    constant: () => lw.map((x) => x.toUpperCase()).join("_"),
    dot: () => lw.join("."),
    path: () => lw.join("/"),
    title: () => lw.map(cap).join(" "),
    train: () => lw.map(cap).join("-"),
    sentence: () => cap(lw.join(" ")),
  };
  return map[style]();
}

function caseConverter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  const style = o.choice(
    "case",
    ["camel", "pascal", "snake", "kebab", "constant", "dot", "path", "title", "sentence", "train", "upper", "lower"] as const,
    "camel",
  );
  const out = o.bool("perLine", true)
    ? linesOf(text)
        .map((l) => convertCase(l, style))
        .join("\n")
    : convertCase(text, style);
  return R(out + "\n", "converted.txt");
}

const TRANSLIT: Record<string, string> = {
  ß: "ss",
  æ: "ae",
  Æ: "AE",
  ø: "o",
  Ø: "O",
  đ: "d",
  Đ: "D",
  ł: "l",
  Ł: "L",
  œ: "oe",
  Œ: "OE",
  þ: "th",
  ð: "d",
};
/** `unicodedata.combining(c) != 0` for the marks NFKD produces from Latin letters (and most other scripts' nonspacing marks). */
const isCombining = (c: string) => /^\p{Mn}$/u.test(c) && !/^[฀-๿ក-៿]$/u.test(c);

function slugGenerator(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  const sep = o.choice("separator", ["-", "_"] as const, "-");
  const keepUnicode = o.bool("keepUnicode", false);
  const low = o.bool("lowercase", true);
  const maxLen = o.int("maxLength", 0, 0, 500) || 0;
  const one = (s: string) => {
    if (o.bool("transliterate", true)) {
      s = cps(s)
        .map((c) => TRANSLIT[c] ?? c)
        .join("")
        .normalize("NFKD");
      s = keepUnicode
        ? s.normalize("NFC")
        : cps(s)
            .filter((c) => !isCombining(c))
            .join("");
    }
    s = low ? s.toLowerCase() : s;
    s = s.replace(keepUnicode ? /[^\p{L}\p{N}\p{M}]+/gu : /[^A-Za-z0-9]+/g, " ");
    let slug = pySplit(s).join(sep);
    if (maxLen && cpLen(slug) > maxLen)
      slug = cps(slug)
        .slice(0, maxLen)
        .join("")
        .replace(new RegExp(`\\${sep}+$`), "");
    return slug;
  };
  const lines = o.bool("perLine", true) ? linesOf(text) : [text];
  const out = lines.map(one);
  if (!out.some(Boolean)) throw E("EMPTY_RESULT", runtimeT("engineErrors.dev.noUsableCharactersWereLeftTurn"));
  return R(out.join("\n") + "\n", "slug.txt");
}

// ------------------------------------------------------------------------------------------------- lorem ipsum
const LOREM = (
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud " +
  "exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur " +
  "sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nunc pulvinar sapien " +
  "ligula vestibulum ante primis faucibus orci luctus ultrices posuere cubilia curae donec velit neque auctor integer feugiat scelerisque varius morbi"
).split(" ");
const START = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";
const pyCap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s);

function sentence(r: Rng, first: boolean, start: boolean): string {
  if (first && start) {
    const words = START.toLowerCase().replace(/,/g, "").split(" ");
    const extra = r.randint(0, 6);
    for (let i = 0; i < extra; i++) words.push(r.choice(LOREM));
    const s = START + (extra ? " " + words.slice(START.split(" ").length).join(" ") : "");
    return s + ".";
  }
  const n = r.randint(6, 16);
  const words = Array.from({ length: n }, () => r.choice(LOREM));
  if (n > 9) words[Math.floor(n / 2)] += ",";
  return pyCap(words[0]) + " " + words.slice(1).join(" ") + ".";
}

function loremHeading(r: Rng): string {
  const n = r.randint(2, 5);
  const words = Array.from({ length: n }, () => r.choice(LOREM));
  return pyCap(words[0]) + (words.length > 1 ? " " + words.slice(1).join(" ") : "");
}

function loremIpsumGenerator(o: Opts): TextOut {
  const unit = o.choice("unit", ["paragraphs", "sentences", "words", "lists"] as const, "paragraphs");
  const format = o.choice("format", ["plain", "html", "markdown", "json"] as const, "plain");
  const lengthOpt = o.choice("paragraphLength", ["short", "medium", "long"] as const, "medium");
  const includeHeadings = o.bool("includeHeadings", false);
  const caps = { paragraphs: 100, sentences: 500, words: 5000, lists: 500 };
  const count = o.int("count", 3, 1, caps[unit]) || 3;
  const start = o.bool("startWithLorem", true);
  const r = makeRng(o.int("seed", 1, 0, 2 ** 31 - 1) ?? 1);
  const paraBounds: [number, number] = lengthOpt === "short" ? [2, 3] : lengthOpt === "long" ? [8, 12] : [4, 7];

  const ext = format === "html" ? "html" : format === "markdown" ? "md" : format === "json" ? "json" : "txt";
  const filename = `lorem-ipsum.${ext}`;

  if (unit === "words") {
    const words = start ? START.toLowerCase().replace(/,/g, "").split(" ") : [];
    while (words.length < count) words.push(r.choice(LOREM));
    const picked = words.slice(0, count);
    const plain = picked.join(" ").slice(0, 1).toUpperCase() + picked.join(" ").slice(1) + ".";
    const out = format === "html" ? `<p>${plain}</p>` : format === "json" ? dumpJson(picked) : plain;
    return R(out + "\n", filename, { unit, count });
  }

  if (unit === "sentences") {
    const items = Array.from({ length: count }, (_, i) => sentence(r, i === 0, start));
    const out = format === "html" ? items.map((s) => `<p>${s}</p>`).join("\n") : format === "json" ? dumpJson(items) : items.join(" ");
    return R(out + "\n", filename, { unit, count });
  }

  if (unit === "lists") {
    const items = Array.from({ length: count }, (_, i) => sentence(r, i === 0, start).replace(/\.$/, ""));
    const out =
      format === "html"
        ? `<ul>\n${items.map((s) => `  <li>${s}</li>`).join("\n")}\n</ul>`
        : format === "json"
          ? dumpJson(items)
          : items.map((s) => `- ${s}`).join("\n");
    return R(out + "\n", filename, { unit, count });
  }

  const sections: { heading?: string; body: string }[] = [];
  for (let p = 0; p < count; p++) {
    const heading = includeHeadings ? loremHeading(r) : undefined;
    const k = r.randint(paraBounds[0], paraBounds[1]);
    const body = Array.from({ length: k }, (_, i) => sentence(r, i === 0 && p === 0, start)).join(" ");
    sections.push({ ...(heading ? { heading } : {}), body });
  }

  let out: string;
  if (format === "html") {
    out = sections.map((s) => `${s.heading ? `<h2>${s.heading}</h2>\n` : ""}<p>${s.body}</p>`).join("\n\n");
  } else if (format === "markdown") {
    out = sections.map((s) => `${s.heading ? `## ${s.heading}\n\n` : ""}${s.body}`).join("\n\n");
  } else if (format === "json") {
    out = dumpJson(includeHeadings ? sections : sections.map((s) => s.body));
  } else {
    out = sections.map((s) => `${s.heading ? `${s.heading}\n` : ""}${s.body}`).join("\n\n");
  }
  return R(out + "\n", filename, { unit, count });
}

// ------------------------------------------------------------------------------------------------- lines
function naturalKey(s: string): (string | number)[] {
  return s.split(/(\d+)/).map((t) => (/^\d+$/.test(t) ? Number(t) : t.toLowerCase()));
}
function cmpKeys(a: (string | number)[], b: (string | number)[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}
const strCmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function lineSorterDeduplicator(o: Opts): TextOut {
  let lines = linesOf(textIn(o, "input", true, undefined, "some lines of text"));
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  const before = lines.length;
  if (o.bool("trim", false)) lines = lines.map((x) => pyStrip(x));
  if (o.bool("removeEmpty", false)) lines = lines.filter((x) => pyStrip(x));
  const cs = o.bool("caseSensitive", true);
  if (o.bool("dedupe", true)) {
    const seen = new Set<string>();
    lines = lines.filter((x) => {
      const k = cs ? x : x.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const mode = o.choice("sort", ["none", "asc", "desc", "natural", "length", "reverse"] as const, "asc");
  const kf = (x: string) => (cs ? x : x.toLowerCase());
  if (mode === "asc") lines.sort((a, b) => strCmp(kf(a), kf(b)));
  else if (mode === "desc")
    lines = lines
      .map((x, i) => [x, i] as const)
      .sort((a, b) => strCmp(kf(b[0]), kf(a[0])) || a[1] - b[1])
      .map(([x]) => x);
  else if (mode === "natural") lines.sort((a, b) => cmpKeys(naturalKey(a), naturalKey(b)));
  else if (mode === "length") lines.sort((a, b) => cpLen(a) - cpLen(b) || strCmp(kf(a), kf(b)));
  else if (mode === "reverse") lines.reverse();
  return R(lines.join("\n") + "\n", "lines.txt", { linesBefore: before, linesAfter: lines.length, removed: before - lines.length });
}

// ------------------------------------------------------------------------------------------------- counter
function wordCharByteCounter(o: Opts): TextOut {
  const text = textIn(o, "input", false, undefined, "some text");
  const words = pySplit(text);
  const seg =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length
      : cpLen(text);
  const stripped = text.trim();
  const sentences = stripped ? (stripped.match(/[^.!?។៕\n]+[.!?។៕]+(?=\s|$)|[^.!?។៕\n]+$/gmu) ?? []).length : 0;
  const paragraphs = text.split(/\n\s*\n/u).filter((p) => p.trim()).length;
  const freq = new Map<string, number>();
  for (const w of words) {
    const k = pyStripChars(w, ".,;:!?\"'()[]{}").toLowerCase();
    if (k) freq.set(k, (freq.get(k) ?? 0) + 1);
  }
  const top = [...freq]
    .map(([w, c], i) => [w, c, i] as const)
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .slice(0, 10);
  const report = new PyDict([
    ["characters", cpLen(text)],
    ["charactersNoSpaces", cpLen(text.replace(/\s/gu, ""))],
    ["userPerceivedCharacters", seg],
    ["words", words.length],
    ["lines", text ? linesOf(text).length : 0],
    ["sentences", sentences],
    ["paragraphs", paragraphs],
    ["bytesUtf8", new TextEncoder().encode(text).length],
    ["bytesUtf16", text.length * 2],
    ["bytesUtf32", cpLen(text) * 4],
    ["readingTimeMinutes", pf(pyRound(words.length / 200, 1))],
    ["speakingTimeMinutes", pf(pyRound(words.length / 130, 1))],
    [
      "topWords",
      top.map(
        ([w, c]) =>
          new PyDict([
            ["word", w],
            ["count", c],
          ]),
      ),
    ],
    [
      "note",
      tx(
        "Words are counted between spaces; languages written without spaces (Khmer, Thai, Chinese) count each space-separated phrase as one word.",
      ),
    ],
  ] as [string, PyVal][]);
  return R(dumpJson(report) + "\n", "counts.json", { words: words.length, characters: cpLen(text) });
}
function pyStripChars(s: string, chars: string): string {
  const set = new Set(cps(chars));
  const a = cps(s);
  let [i, j] = [0, a.length];
  while (i < j && set.has(a[i])) i++;
  while (j > i && set.has(a[j - 1])) j--;
  return a.slice(i, j).join("");
}

// ------------------------------------------------------------------------------------------------- curl -> fetch
/** `shlex.split(s, posix=True)`. */
function shlexSplit(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let has = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      if (has) out.push(cur);
      [cur, has] = ["", false];
      i++;
    } else if (c === "\\") {
      if (i + 1 >= s.length) throw new RangeError("No escaped character");
      cur += s[i + 1];
      has = true;
      i += 2;
    } else if (c === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new RangeError("No closing quotation");
      cur += s.slice(i + 1, end);
      has = true;
      i = end + 1;
    } else if (c === '"') {
      i++;
      has = true;
      for (;;) {
        if (i >= s.length) throw new RangeError("No closing quotation");
        const d = s[i];
        if (d === '"') {
          i++;
          break;
        }
        if (d === "\\" && i + 1 < s.length && (s[i + 1] === '"' || s[i + 1] === "\\")) {
          cur += s[i + 1];
          i += 2;
        } else {
          cur += d;
          i++;
        }
      }
    } else {
      cur += c;
      has = true;
      i++;
    }
  }
  if (has) out.push(cur);
  return out;
}

const CURL_NOARG = new Set([
  "-s",
  "-S",
  "-k",
  "-L",
  "-v",
  "-i",
  "-f",
  "-g",
  "-#",
  "--compressed",
  "--silent",
  "--show-error",
  "--insecure",
  "--location",
  "--verbose",
  "--include",
  "--fail",
  "--globoff",
  "--http1.1",
  "--http2",
  "-N",
  "--no-buffer",
  "-O",
  "-J",
  "--tlsv1.2",
]);
const DATA_FLAGS = new Set(["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"]);

function curlToFetchConverter(o: Opts): TextOut {
  let cmd = textIn(o, "input", true, 100_000, "a curl command");
  cmd = cmd
    .replace(/\\\r?\n/g, " ")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ")
    .trim();
  let toks: string[];
  try {
    toks = shlexSplit(cmd);
  } catch {
    throw E("INVALID_CURL", runtimeT("engineErrors.dev.theCommandHasAnUnclosedQuote"));
  }
  if (toks.length > 1000) throw E("INPUT_TOO_LARGE", runtimeT("engineErrors.dev.theCommandIsTooLong"));
  if (toks[0] === "$") toks = toks.slice(1);
  if (toks[0] === "curl") toks = toks.slice(1);
  else if (toks.length && !toks[0].startsWith("-") && !toks[0].startsWith("http"))
    throw E("INVALID_CURL", runtimeT("engineErrors.dev.theCommandShouldStartWithCurl"));
  let url: string | null = null;
  let method: string | null = null;
  const headers: [string, string][] = [];
  const data: string[] = [];
  const forms: string[] = [];
  const notes: string[] = [];
  let getMode = false;
  let head = false;
  let i = 0;
  const need = (flag: string) => {
    i += 1;
    if (i >= toks.length) throw E("INVALID_CURL", runtimeT("engineErrors.dev.theOptionNeedsAValue", { flag }));
    return toks[i];
  };
  while (i < toks.length) {
    const t = toks[i];
    if (t === "-X" || t === "--request") method = need(t).toUpperCase();
    else if (t === "-H" || t === "--header") {
      const h = need(t);
      if (!h.includes(":")) throw E("INVALID_CURL", runtimeT("engineErrors.dev.theHeaderNeedsAColonName", { h: h.slice(0, 40) }));
      const at = h.indexOf(":");
      headers.push([h.slice(0, at).trim(), h.slice(at + 1).trim()]);
    } else if (DATA_FLAGS.has(t)) data.push(need(t));
    else if (t === "--json") {
      data.push(need(t));
      headers.push(["Content-Type", "application/json"], ["Accept", "application/json"]);
    } else if (["-F", "--form", "--form-string"].includes(t)) forms.push(need(t));
    else if (t === "-u" || t === "--user") headers.push(["Authorization", "Basic " + b64encode(new TextEncoder().encode(need(t)))]);
    else if (t === "-b" || t === "--cookie") {
      headers.push(["Cookie", need(t)]);
      notes.push("Browsers ignore a Cookie header set from JavaScript; use credentials: 'include' instead.");
    } else if (t === "-A" || t === "--user-agent") {
      headers.push(["User-Agent", need(t)]);
      notes.push("Browsers do not allow overriding User-Agent from fetch().");
    } else if (t === "-e" || t === "--referer") headers.push(["Referer", need(t)]);
    else if (t === "-I" || t === "--head") head = true;
    else if (t === "-G" || t === "--get") getMode = true;
    else if (t === "--url") url = need(t);
    else if (CURL_NOARG.has(t)) {
      /* skipped */
    } else if (t.startsWith("-") && !t.startsWith("--") && t.length > 2 && [...t.slice(1)].every((c) => CURL_NOARG.has("-" + c))) {
      /* combined short flags */
    } else if (t.startsWith("-")) {
      notes.push(`Option ${t} is not supported and was skipped.`);
      if (t.startsWith("--") && i + 1 < toks.length && !toks[i + 1].startsWith("-") && !/^https?:\/\//.test(toks[i + 1])) i += 1;
    } else url = url ?? t;
    i += 1;
  }
  if (!url) throw E("INVALID_CURL", runtimeT("engineErrors.dev.noUrlWasFoundInThe"));
  if (!/^https?:\/\//i.test(url)) url = url.includes("://") ? url : "https://" + url;
  if (!/^https?:\/\//i.test(url)) throw E("INVALID_CURL", runtimeT("engineErrors.dev.onlyHttpAndHttpsUrlsAre"));
  let body: string | null = null;
  if (data.length) {
    let joined = data.join("&");
    if (joined.startsWith("@")) {
      notes.push("Data read from a file (@file) cannot be converted - replace the body by hand.");
      joined = "/* contents of " + joined.slice(1) + " */";
    }
    if (getMode) url += (url.includes("?") ? "&" : "?") + joined;
    else body = joined;
  }
  if (head) method = "HEAD";
  method = method ?? (body !== null || forms.length ? "POST" : "GET");
  const hdr = new Map(headers.map(([k, v]) => [k.toLowerCase(), v]));
  const opts: string[] = [];
  const outLines: string[] = [];
  const j = (v: string) => dumpJson(v, null);
  if (forms.length) {
    outLines.push("const formData = new FormData();");
    for (const f of forms) {
      const at = f.indexOf("=");
      const [k, v] = at < 0 ? [f, ""] : [f.slice(0, at), f.slice(at + 1)];
      outLines.push(
        v.startsWith("@")
          ? `// formData.append(${j(k)}, fileInput.files[0]); // file: ${v.slice(1)}`
          : `formData.append(${j(k)}, ${j(v)});`,
      );
    }
    outLines.push("");
  }
  if (method !== "GET") opts.push(`  method: ${j(method)}`);
  if (headers.length) opts.push("  headers: {\n" + headers.map(([k, v]) => `    ${j(k)}: ${j(v)}`).join(",\n") + "\n  }");
  if (forms.length) opts.push("  body: formData");
  else if (body !== null) {
    let asJson: PyVal | undefined;
    if ((hdr.get("content-type") ?? "").toLowerCase().includes("json") || ["{", "["].includes(body.trimStart().slice(0, 1))) {
      try {
        asJson = loadJson(body);
      } catch {
        asJson = undefined;
      }
    }
    if (asJson !== undefined && (isDict(asJson) || Array.isArray(asJson)))
      opts.push("  body: JSON.stringify(" + dumpJson(asJson, 2).replace(/\n/g, "\n  ") + ")");
    else opts.push(`  body: ${j(body)}`);
  }
  const options = opts.length ? "{\n" + opts.join(",\n") + "\n}" : "";
  const call = `fetch(${j(url)}` + (options ? `, ${options}` : "") + ")";
  if (o.choice("style", ["promise", "async"] as const, "async") === "async") {
    outLines.push(
      "async function run() {",
      "  const response = await " + call.replace(/\n/g, "\n  ") + ";",
      "  if (!response.ok) throw new Error(`HTTP ${response.status}`);",
      "  const data = await response.text();",
      "  console.log(data);",
      "}",
      "run().catch(console.error);",
    );
  } else
    outLines.push(
      call,
      "  .then((response) => response.text())",
      "  .then((data) => console.log(data))",
      "  .catch((error) => console.error(error));",
    );
  let text = outLines.join("\n") + "\n";
  if (notes.length) text += "\n" + [...new Set(notes)].map((n) => "// Note: " + n).join("\n") + "\n";
  return R(text, "fetch.js", { method, url });
}

// ------------------------------------------------------------------------------------------------- cron
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DOWS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DOW_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DOW3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};
type Spec = [string, number, number, string[] | null];
const FIELD_SPEC: Spec[] = [
  ["minute", 0, 59, null],
  ["hour", 0, 23, null],
  ["day of month", 1, 31, null],
  ["month", 1, 12, MONTHS],
  ["day of week", 0, 7, DOWS],
];

function cronNum(tok: string, lo: number, hi: number, names: string[] | null, field: string): number {
  const t = tok.toLowerCase();
  if (names && names.includes(t)) return names.indexOf(t) + (field === "month" ? 1 : 0);
  if (!/^\d{1,3}$/.test(t)) throw E("INVALID_CRON", runtimeT("engineErrors.dev.fieldIsNotAValidValue", { field, tok }));
  const n = Number(t);
  if (n < lo || n > hi) throw E("INVALID_CRON", runtimeT("engineErrors.dev.fieldIsOutOfRange", { field, n, lo, hi }));
  return n;
}

function parseField(s: string, [field, lo, hi, names]: Spec): Set<number> {
  if (s === "?") s = "*";
  let values = new Set<number>();
  for (const part of s.split(",")) {
    if (!part) throw E("INVALID_CRON", runtimeT("engineErrors.dev.fieldEmptyListItem", { field }));
    const at = part.indexOf("/");
    const [rng, slash, stepS] = at < 0 ? [part, false, ""] : [part.slice(0, at), true, part.slice(at + 1)];
    if (slash && !/^[1-9]\d{0,2}$/.test(stepS)) throw E("INVALID_CRON", runtimeT("engineErrors.dev.fieldTheStepMustBeA", { field, stepS }));
    const step = slash ? Number(stepS) : 1;
    let a: number;
    let b: number;
    if (rng === "*" || rng === "?") {
      [a, b] = [lo, hi];
      if (field === "day of week") b = 6;
    } else if (rng.includes("-")) {
      const k = rng.indexOf("-");
      a = cronNum(rng.slice(0, k), lo, hi, names, field);
      b = cronNum(rng.slice(k + 1), lo, hi, names, field);
      if (a > b) throw E("INVALID_CRON", runtimeT("engineErrors.dev.fieldTheRangeRunsBackwards", { field, rng }));
    } else {
      a = cronNum(rng, lo, hi, names, field);
      b = slash ? hi : a;
    }
    for (let v = a; v <= b; v += step) values.add(v);
  }
  if (field === "day of week") values = new Set([...values].map((v) => (v === 7 ? 0 : v)));
  return values;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const p2 = (n: number) => String(n).padStart(2, "0");
const sortNum = (s: Set<number>) => [...s].sort((a, b) => a - b);
const DOW_KH = ["ថ្ងៃអាទិត្យ", ...WEEKDAYS_KH.slice(0, 6)];

/** Same description as describe(), in Khmer (the English text is built unchanged below). */
function describeKh(expr: string[], sets: Set<number>[]): string {
  const [mi, ho, dom, mon, dow] = expr;
  const [mset, hset] = sets;
  const simple = (x: string) => [...x].every((ch) => /\d/.test(ch) || ch === ",");
  const parts: string[] = [];
  let mpart: string;
  if (mi === "*") mpart = "រៀងរាល់នាទី";
  else if (/^\*\/\d+$/.test(mi)) mpart = `រៀងរាល់ ${Number(mi.slice(2))} នាទី`;
  else if (simple(mi)) mpart = "នៅនាទីទី " + sortNum(mset).join(", ");
  else mpart = `នៅនាទីទី ${mi}`;
  if (ho === "*") parts.push(mpart + (mpart.startsWith("នៅនាទីទី") ? " នៃរៀងរាល់ម៉ោង" : ""));
  else if (simple(mi) && simple(ho) && mset.size * hset.size <= 6)
    parts.push(
      "នៅម៉ោង " +
        sortNum(hset)
          .flatMap((h) => sortNum(mset).map((m) => `${p2(h)}:${p2(m)}`))
          .join(", "),
    );
  else if (/^\d+-\d+$/.test(ho)) {
    const [a, b] = ho.split("-");
    parts.push(`${mpart}, ចន្លោះម៉ោង ${p2(Number(a))}:00 ដល់ ${p2(Number(b))}:59`);
  } else if (/^\*\/\d+$/.test(ho)) parts.push(`${mpart}, រៀងរាល់ ${Number(ho.slice(2))} ម៉ោង`);
  else if (simple(ho)) parts.push(`${mpart}, ក្នុងម៉ោងទី ${sortNum(hset).join(", ")}`);
  else parts.push(`${mpart}, ក្នុងម៉ោងទី ${ho}`);
  if (dom !== "*" && dom !== "?") parts.push(`នៅថ្ងៃទី ${dom} នៃខែ`);
  if (mon !== "*")
    parts.push(
      "ក្នុងខែ " +
        sortNum(sets[3])
          .map((m) => MONTHS_KH[m - 1])
          .join(", "),
    );
  if (dow !== "*" && dow !== "?") {
    const d = sortNum(sets[4]);
    if (d.join() === "1,2,3,4,5") parts.push("ក្នុងថ្ងៃធ្វើការ (ថ្ងៃច័ន្ទដល់ថ្ងៃសុក្រ)");
    else if (d.join() === "0,6") parts.push("ក្នុងចុងសប្តាហ៍");
    else parts.push("នៅ" + d.map((x) => DOW_KH[x % 7]).join(", "));
  }
  let text = parts.join(" ");
  if (dom !== "*" && dom !== "?" && dow !== "*" && dow !== "?")
    text += " (នៅពេលកំណត់ទាំងថ្ងៃនៃខែ និងថ្ងៃក្នុងសប្តាហ៍ ការងារនឹងដំណើរការនៅពេលណាមួយក្នុងចំណោមពីរត្រូវគ្នា)";
  return text;
}

function describe(expr: string[], sets: Set<number>[]): string {
  const [mi, ho, dom, mon, dow] = expr;
  const [mset, hset] = sets;
  const simple = (x: string) => [...x].every((ch) => /\d/.test(ch) || ch === ",");
  const parts: string[] = [];
  let mpart: string;
  if (mi === "*") mpart = "Every minute";
  else if (/^\*\/\d+$/.test(mi)) mpart = `Every ${plural(Number(mi.slice(2)), "minute")}`;
  else if (simple(mi)) mpart = "At minute " + sortNum(mset).join(", ");
  else mpart = `At minute ${mi}`;
  if (ho === "*") parts.push(mpart + (mpart.startsWith("At minute") ? " past every hour" : ""));
  else if (simple(mi) && simple(ho) && mset.size * hset.size <= 6)
    parts.push(
      "At " +
        sortNum(hset)
          .flatMap((h) => sortNum(mset).map((m) => `${p2(h)}:${p2(m)}`))
          .join(", "),
    );
  else if (/^\d+-\d+$/.test(ho)) {
    const [a, b] = ho.split("-");
    parts.push(`${mpart}, between ${p2(Number(a))}:00 and ${p2(Number(b))}:59`);
  } else if (/^\*\/\d+$/.test(ho)) parts.push(`${mpart}, every ${plural(Number(ho.slice(2)), "hour")}`);
  else if (simple(ho)) parts.push(`${mpart}, during hour ${sortNum(hset).join(", ")}`);
  else parts.push(`${mpart}, during hours ${ho}`);
  if (dom !== "*" && dom !== "?") parts.push(`on day ${dom} of the month`);
  if (mon !== "*")
    parts.push(
      "in " +
        sortNum(sets[3])
          .map((m) => MONTH_FULL[m - 1])
          .join(", "),
    );
  if (dow !== "*" && dow !== "?") {
    const d = sortNum(sets[4]);
    if (d.join() === "1,2,3,4,5") parts.push("on weekdays (Monday to Friday)");
    else if (d.join() === "0,6") parts.push("on weekends");
    else parts.push("on " + d.map((x) => DOW_FULL[x]).join(", "));
  }
  let text = parts.join(" ");
  if (dom !== "*" && dom !== "?" && dow !== "*" && dow !== "?")
    text += " (when both a day of the month and a weekday are set, the job runs when EITHER matches)";
  return text;
}

function cronExpressionParser(o: Opts): TextOut {
  const raw = textIn(o, "input", true, 500, "a cron expression").trim();
  o.bool("withSeconds", false);
  const expr = MACROS[raw.toLowerCase()] ?? raw;
  let fields = pySplit(expr);
  let secs = new Set([0]);
  let secField = "";
  let hasSeconds = false;
  if (fields.length === 6) {
    hasSeconds = true;
    [secField, ...fields] = fields;
    secs = parseField(secField, ["second", 0, 59, null]);
  } else if (fields.length !== 5) {
    throw E("INVALID_CRON", runtimeT("engineErrors.dev.expected5FieldsMinuteHourDay", { fields: fields.length }));
  }
  const sets = fields.map((f, i) => parseField(f, FIELD_SPEC[i]));
  const stars = fields.map((f) => f === "*" || f === "?" || f === "*/1");
  const count = o.int("count", 5, 1, 50) || 5;
  const startS = o.str("startFrom", null, false, null, 40);
  let start: number;
  if (startS) {
    const t = startS.trim().replace("Z", "+00:00").replace(" ", "T");
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2})(?::(\d{2})(?::(\d{2})(?:\.\d+)?)?)?)?([+-]\d{2}:?\d{2})?$/.exec(t);
    if (!m) throw E("INVALID_OPTION", runtimeT("engineErrors.dev.startFromMustBeADate"));
    let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
    if (m[7]) {
      const sign = m[7][0] === "-" ? -1 : 1;
      const d = m[7].slice(1).replace(":", "");
      ms -= sign * (Number(d.slice(0, 2)) * 3600 + Number(d.slice(2, 4)) * 60) * 1000;
    }
    start = ms;
  } else start = Date.now();
  const runs: string[] = [];
  const d0 = new Date(start);
  let day = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
  // Long enough for 50 runs of the rarest schedule (29 February).
  const limit = day + 366 * 210 * 86_400_000;
  const [sm, sh, sdom, smon, sdow] = sets;
  const [domStar, dowStar] = [stars[2], stars[4]];
  outer: while (day <= limit && runs.length < count) {
    const d = new Date(day);
    const dOk = sdom.has(d.getUTCDate());
    const wOk = sdow.has(d.getUTCDay());
    const matchDay = !domStar && !dowStar ? dOk || wOk : dOk && wOk;
    if (smon.has(d.getUTCMonth() + 1) && matchDay) {
      for (const h of sortNum(sh)) {
        for (const m of sortNum(sm)) {
          for (const s of sortNum(secs)) {
            const t = day + (h * 3600 + m * 60 + s) * 1000;
            if (t > start) {
              const td = new Date(t);
              runs.push(
                `${td.getUTCFullYear()}-${p2(td.getUTCMonth() + 1)}-${p2(td.getUTCDate())} ${p2(h)}:${p2(m)}:${p2(s)} UTC (${khActive() ? DOW_KH[td.getUTCDay()] : DOW3[td.getUTCDay()]})`,
              );
              if (runs.length >= count) break outer;
            }
          }
        }
      }
    }
    day += 86_400_000;
  }
  const sd = new Date(start);
  const fieldsDict = new PyDict([
    ...(hasSeconds ? ([["second", secField]] as [string, PyVal][]) : []),
    ...FIELD_SPEC.map(([n], i) => [n, fields[i]] as [string, PyVal]),
  ]);
  const report = new PyDict([
    ["valid", true],
    ["expression", raw],
    ["normalized", raw.toLowerCase() in MACROS ? expr : null],
    ["fields", fieldsDict],
    [
      "description",
      khActive()
        ? describeKh(fields, sets) + (hasSeconds ? ` (វិនាទី៖ ${secField})` : "")
        : describe(fields, sets) + (hasSeconds ? ` (seconds: ${secField})` : ""),
    ],
    ["timezone", "UTC"],
    [
      "startedFrom",
      `${sd.getUTCFullYear()}-${p2(sd.getUTCMonth() + 1)}-${p2(sd.getUTCDate())} ${p2(sd.getUTCHours())}:${p2(sd.getUTCMinutes())}:${p2(sd.getUTCSeconds())} UTC`,
    ],
    ["nextRuns", runs],
  ] as [string, PyVal][]);
  if (!runs.length) report.set("note", tx("No run time was found in the next 8 years (for example, February 30th never happens)."));
  return R(dumpJson(report) + "\n", "cron.json", { nextRuns: runs.length });
}

// ------------------------------------------------------------------------------------------------- semver
const PRE_ID = String.raw`(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)`;
const SEMVER = new RegExp(
  String.raw`^[v=]?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(${PRE_ID}(?:\.${PRE_ID})*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$`,
);
type Sv = [number, number, number, string[], string[]];

function parseSemver(s: string, label: string): Sv {
  s = s.trim();
  const m = s.length <= 256 ? SEMVER.exec(s) : null;
  if (!m) throw E("INVALID_SEMVER", runtimeT("engineErrors.dev.isNotAValidSemanticVersion", { label, s: s.slice(0, 40) }));
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? m[4].split(".") : [], m[5] ? m[5].split(".") : []];
}

function cmpPre(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 0;
  if (!a.length) return 1;
  if (!b.length) return -1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const [x, y] = [a[i], b[i]];
    if (x === y) continue;
    const [xn, yn] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (xn && yn) return BigInt(x) < BigInt(y) ? -1 : 1;
    if (xn) return -1;
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return Math.sign(a.length - b.length);
}
function cmpSv(a: Sv, b: Sv): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return cmpPre(a[3], b[3]);
}
const fmtSv = (v: Sv) => `${v[0]}.${v[1]}.${v[2]}` + (v[3].length ? "-" + v[3].join(".") : "");

type Comp = [string, Sv];
function partial(tok: string): [(number | null)[], string[]] {
  const m = /^[v=]?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(tok);
  if (!m) throw E("INVALID_SEMVER", runtimeT("engineErrors.dev.isNotAValidVersionRange", { tok: tok.slice(0, 40) }));
  return [[m[1], m[2], m[3]].map((g) => (g === undefined || "xX*".includes(g) ? null : Number(g))), m[4] ? m[4].split(".") : []];
}
const sv = (a: number, b: number, c: number, pre: string[] = []): Sv => [a, b, c, pre, []];

function comparators(tok: string): Comp[] {
  const m = /^(\^|~>?|>=|<=|>|<|=)?\s*([\s\S]*)$/.exec(tok)!;
  const [op, rest] = [m[1] ?? "", m[2]];
  if (["", "*", "x", "X"].includes(rest)) return [[">=", sv(0, 0, 0)]];
  const [[M, mi, pa], pre] = partial(rest);
  const lo = sv(M ?? 0, mi ?? 0, pa ?? 0, pre);
  const any: Comp[] = [[">=", sv(0, 0, 0)]];
  if (op === "^") {
    if (M === null) return any;
    const hi = M > 0 || mi === null ? sv(M + 1, 0, 0) : mi > 0 || pa === null ? sv(0, mi + 1, 0) : sv(0, 0, pa + 1);
    return [
      [">=", lo],
      ["<", hi],
    ];
  }
  if (op === "~" || op === "~>") {
    if (M === null) return any;
    return [
      [">=", lo],
      ["<", mi === null ? sv(M + 1, 0, 0) : sv(M, mi + 1, 0)],
    ];
  }
  if (op === "" || op === "=") {
    if (M === null) return any;
    if (mi === null)
      return [
        [">=", lo],
        ["<", sv(M + 1, 0, 0)],
      ];
    if (pa === null)
      return [
        [">=", lo],
        ["<", sv(M, mi + 1, 0)],
      ];
    return [["=", lo]];
  }
  if (op === ">") {
    if (M === null) return [["<", sv(0, 0, 0)]];
    if (mi === null) return [[">=", sv(M + 1, 0, 0)]];
    if (pa === null) return [[">=", sv(M, mi + 1, 0)]];
    return [[">", lo]];
  }
  if (op === ">=") return [[">=", lo]];
  if (op === "<") return [["<", lo]];
  if (M === null) return any;
  if (mi === null) return [["<", sv(M + 1, 0, 0)]];
  if (pa === null) return [["<", sv(M, mi + 1, 0)]];
  return [["<=", lo]];
}

function satisfies(v: Sv, rng: string): boolean {
  for (let alt of rng.split("||")) {
    alt = alt.trim().replace(/\s+-\s+/g, " - ");
    let comps: Comp[] = [];
    if (alt.includes(" - ")) {
      const k = alt.indexOf(" - ");
      comps = [...comparators(">=" + alt.slice(0, k).trim()), ...comparators("<=" + alt.slice(k + 3).trim())];
    } else for (const t of pySplit(alt.replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, "$1"))) comps.push(...comparators(t));
    if (!comps.length) comps = [[">=", sv(0, 0, 0)]];
    let ok = comps.every(([op, c]) => {
      const r = cmpSv(v, c);
      return { "=": r === 0, ">=": r >= 0, ">": r > 0, "<": r < 0, "<=": r <= 0 }[op]!;
    });
    if (ok && v[3].length) ok = comps.some(([, c]) => c[3].length && c[0] === v[0] && c[1] === v[1] && c[2] === v[2]);
    if (ok) return true;
  }
  return false;
}

function bump(v: Sv, k: string, preid: string): Sv {
  const [M, mi, pa] = v;
  const pre = [...v[3]];
  if (k === "major") return sv(mi === 0 && pa === 0 && pre.length ? M : M + 1, 0, 0);
  if (k === "minor") return sv(M, pa === 0 && pre.length ? mi : mi + 1, 0);
  if (k === "patch") return sv(M, mi, pre.length ? pa : pa + 1);
  if (!pre.length) return sv(M, mi, pa + 1, preid ? [preid, "0"] : ["0"]);
  if (/^\d+$/.test(pre[pre.length - 1])) pre[pre.length - 1] = String(Number(pre[pre.length - 1]) + 1);
  else pre.push("0");
  return sv(M, mi, pa, pre);
}

const svDict = (v: Sv) =>
  new PyDict([
    ["version", fmtSv(v)],
    ["major", v[0]],
    ["minor", v[1]],
    ["patch", v[2]],
    ["prerelease", v[3]],
    ["build", v[4]],
  ] as [string, PyVal][]);

function semverComparator(o: Opts): TextOut {
  const a = parseSemver(o.str("versionA", null, true, null, 300) || "", "Version A");
  const bRaw = o.str("versionB", null, false, null, 300);
  const b = bRaw ? parseSemver(bRaw, "Version B") : null;
  const report = new PyDict([["versionA", svDict(a)]] as [string, PyVal][]);
  let result: number | null = null;
  if (b) {
    const r = cmpSv(a, b);
    result = r;
    const diffBy =
      r === 0
        ? "none (build metadata is ignored when comparing)"
        : a[0] !== b[0]
          ? "major"
          : a[1] !== b[1]
            ? "minor"
            : a[2] !== b[2]
              ? "patch"
              : "prerelease";
    report.set("versionB", svDict(b));
    report.set(
      "comparison",
      new PyDict([
        ["result", r],
        ["summary", r === 0 ? "A and B have the same precedence" : r < 0 ? "A is lower than B" : "A is higher than B"],
        ["differsBy", diffBy],
        ["sorted", r <= 0 ? [fmtSv(a), fmtSv(b)] : [fmtSv(b), fmtSv(a)]],
      ] as [string, PyVal][]),
    );
  }
  const rng = o.str("range", null, false, null, 300);
  if (rng) {
    const sat = new PyDict([["A", satisfies(a, rng)]] as [string, PyVal][]);
    if (b) sat.set("B", satisfies(b, rng));
    report.set(
      "range",
      new PyDict([
        ["expression", rng.trim()],
        ["satisfies", sat],
      ] as [string, PyVal][]),
    );
  }
  const bk = o.choice("bump", ["none", "major", "minor", "patch", "prerelease"] as const, "none");
  if (bk !== "none") {
    const pid = (o.str("prereleaseId", "", false, null, 40) || "").trim();
    if (pid && !/^[0-9A-Za-z-]+$/.test(pid)) throw E("INVALID_OPTION", runtimeT("engineErrors.dev.thePreReleaseLabelCanOnly"));
    report.set(
      "bump",
      new PyDict([
        ["type", bk],
        ["from", fmtSv(a)],
        ["to", fmtSv(bump(a, bk, pid))],
      ]),
    );
  }
  return R(dumpJson(report) + "\n", "semver.json", { comparison: result });
}

// ------------------------------------------------------------------------------------------------- ASCII table
const CTRL = [
  "NUL Null",
  "SOH Start of Heading",
  "STX Start of Text",
  "ETX End of Text",
  "EOT End of Transmission",
  "ENQ Enquiry",
  "ACK Acknowledge",
  "BEL Bell",
  "BS Backspace",
  "HT Horizontal Tab",
  "LF Line Feed",
  "VT Vertical Tab",
  "FF Form Feed",
  "CR Carriage Return",
  "SO Shift Out",
  "SI Shift In",
  "DLE Data Link Escape",
  "DC1 Device Control 1 (XON)",
  "DC2 Device Control 2",
  "DC3 Device Control 3 (XOFF)",
  "DC4 Device Control 4",
  "NAK Negative Acknowledge",
  "SYN Synchronous Idle",
  "ETB End of Transmission Block",
  "CAN Cancel",
  "EM End of Medium",
  "SUB Substitute",
  "ESC Escape",
  "FS File Separator",
  "GS Group Separator",
  "RS Record Separator",
  "US Unit Separator",
];
const NAMES = LATIN1 as Record<string, string>;
const pyTitleWords = (s: string) => s.toLowerCase().replace(/(^|[^a-zA-Z])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());

function asciiRow(n: number): string[] {
  let ch: string;
  let name: string;
  if (n < 32) {
    const k = CTRL[n].indexOf(" ");
    [ch, name] = [CTRL[n].slice(0, k), CTRL[n].slice(k + 1)];
  } else if (n === 32) [ch, name] = ["SP", "Space"];
  else if (n === 127) [ch, name] = ["DEL", "Delete"];
  else if (n >= 128 && n < 160) [ch, name] = ["", "C1 control character"];
  else if (n === 160) [ch, name] = ["NBSP", "No-break space"];
  else if (n === 173) [ch, name] = ["SHY", "Soft hyphen"];
  else [ch, name] = [String.fromCharCode(n), n > 127 ? pyTitleWords(NAMES[String(n)] ?? "") : ""];
  return [
    String(n),
    n.toString(16).toUpperCase().padStart(2, "0"),
    n.toString(8).padStart(3, "0"),
    n.toString(2).padStart(8, "0"),
    ch,
    name,
  ];
}

function asciiTableGenerator(o: Opts): TextOut {
  const start = o.int("start", 0, 0, 255) || 0;
  const e = o.int("end", 127, 0, 255);
  const end = e === null ? 127 : e;
  if (start > end) throw E("INVALID_OPTION", runtimeT("engineErrors.dev.fromMustNotBeGreaterThan"));
  const head = ["Dec", "Hex", "Oct", "Binary", "Char", "Description"];
  const rows = Array.from({ length: end - start + 1 }, (_, i) => asciiRow(start + i));
  const fmt = o.choice("format", ["table", "markdown", "csv", "json"] as const, "table");
  let text: string;
  let name: string;
  if (fmt === "json") {
    text = dumpJson(rows.map((r) => new PyDict(["dec", "hex", "oct", "binary", "char", "description"].map((k, i) => [k, r[i]])))) + "\n";
    name = "ascii-table.json";
  } else if (fmt === "csv") {
    text = [head, ...rows].map((r) => csvRow(r, ",", "\n") + "\n").join("");
    name = "ascii-table.csv";
  } else if (fmt === "markdown") {
    const esc = (c: string) => c.replace(/\|/g, "\\|");
    text =
      "| " +
      head.join(" | ") +
      " |\n|" +
      "---|".repeat(head.length) +
      "\n" +
      rows.map((r) => "| " + r.map(esc).join(" | ") + " |").join("\n") +
      "\n";
    name = "ascii-table.md";
  } else {
    const widths = head.map((h, i) => Math.max(cpLen(h), ...rows.map((r) => cpLen(r[i]))));
    const line = (r: string[]) =>
      r
        .map((c, i) => c + " ".repeat(Math.max(0, widths[i] - cpLen(c))))
        .join("  ")
        .replace(/\s+$/, "");
    text = [line(head), widths.map((w) => "-".repeat(w)).join("  "), ...rows.map(line)].join("\n") + "\n";
    name = "ascii-table.txt";
  }
  return R(text, name, { rows: rows.length });
}

export const TEXT_DEV_TOOLS: Record<string, (o: Opts) => TextOut | Promise<TextOut>> = {
  "regex-tester": regexTester,
  "text-diff-checker": textDiffChecker,
  "json-diff-checker": jsonDiffChecker,
  "case-converter": caseConverter,
  "slug-generator": slugGenerator,
  "lorem-ipsum-generator": loremIpsumGenerator,
  "line-sorter-deduplicator": lineSorterDeduplicator,
  "word-char-byte-counter": wordCharByteCounter,
  "curl-to-fetch-converter": curlToFetchConverter,
  "cron-expression-parser": cronExpressionParser,
  "semver-comparator": semverComparator,
  "ascii-table-generator": asciiTableGenerator,
};
