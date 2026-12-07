/* Developer Tools - web, CSS, SVG, Markdown and front-end helpers (10 tools), ported from dev_web.py.
 * Markdown uses markdown-it (markdown-it-py is its Python port); HTML is parsed with the browser's DOMParser; minifiers are in shared/minify. */
import MarkdownIt from "markdown-it";
import { ClientToolError, FileOut, type TextOut } from "../shared/report";
import { Opts, R, dumpJson, textIn } from "../shared/opts";
import { pf, pyFloatRepr, pyMod, pyRound } from "../shared/py";
import { PyDict, type PyVal } from "../shared/pyjson";
import { escapeHtml } from "../shared/html";
import { cssmin, jsmin } from "../shared/minify";
import { makeQr, qrSvg, QrTooLong, type Ecc } from "../shared/qr";
import { matrixPng } from "../shared/png";
import { parseXml } from "./data";
import CSS_COLORS from "../shared/css-colors.json";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const NAMED = CSS_COLORS as Record<string, string>;
const bytesLen = (s: string) => new TextEncoder().encode(s).length;
const saved = (a: number, b: number) => (a ? pf(pyRound((100 * (a - b)) / a, 1)) : 0);

// ------------------------------------------------------------------------------------------------- Markdown -> HTML
function markdownToHtml(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some Markdown");
  const md = new MarkdownIt("commonmark", { html: false, linkify: false, typographer: false, breaks: o.bool("lineBreaks", false) });
  if (o.bool("gfm", true)) md.enable(["table", "strikethrough"]);
  let body = md.render(text);
  if (o.bool("fullDocument", false)) {
    const title = escapeHtml((o.str("title", "Document", false, null, 200) || "Document").replace(/\n/g, " "), true);
    body = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
      + `<title>${title}</title>\n</head>\n<body>\n${body}</body>\n</html>\n`;
  }
  return R(body, "document.html", { note: "Raw HTML inside the Markdown was escaped, not passed through." });
}

// ------------------------------------------------------------------------------------------------- HTML -> Markdown
const SKIP = new Set(["script", "style", "head", "noscript", "iframe", "object", "embed", "template", "svg", "canvas", "meta", "link", "title"]);
const BLOCK = new Set(["p", "div", "section", "article", "header", "footer", "main", "aside", "nav", "figure", "figcaption", "address", "details", "summary", "form", "fieldset"]);
const safeUrl = (u: string) => {
  u = u.trim();
  if (!u) return false;
  if (/^[A-Za-z][A-Za-z0-9+.\-]*:/.test(u)) return /^(https?|mailto|tel):/i.test(u);
  return true;
};
const mdUrl = (u: string) => u.trim().replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
const PH = String.fromCharCode(0xe000);

function conv(node: Node, depth = 0, inPre = false, stack: string[] = []): string {
  if (node.nodeType === 8) return "";
  if (node.nodeType === 3 || node.nodeType === 4) {
    const s = node.nodeValue ?? "";
    return inPre ? s : s.replace(/[ \t\r\n\f]+/g, " ");
  }
  if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return "";
  const el = node as Element;
  if (depth > 80) return (el.textContent ?? "").trim();
  const name = (el.tagName ?? "").toLowerCase();
  if (SKIP.has(name)) return "";
  const kids = (ip = inPre, ls = stack) => Array.from(node.childNodes).map((c) => conv(c, depth + 1, ip, ls)).join("");
  if (/^h[1-6]$/.test(name)) {
    const t = kids().trim().replace(/\s+/g, " ");
    return t ? `\n\n${"#".repeat(Number(name[1]))} ${t}\n\n` : "";
  }
  if (BLOCK.has(name)) {
    const t = kids().trim();
    return t ? `\n\n${t}\n\n` : "";
  }
  if (name === "br") return PH + "\n";
  if (name === "hr") return "\n\n---\n\n";
  if (name === "strong" || name === "b") {
    const t = kids().trim();
    return t ? `**${t}**` : "";
  }
  if (name === "em" || name === "i") {
    const t = kids().trim();
    return t ? `*${t}*` : "";
  }
  if (["del", "s", "strike"].includes(name)) {
    const t = kids().trim();
    return t ? `~~${t}~~` : "";
  }
  if (name === "code" && !inPre) {
    const t = el.textContent ?? "";
    const fence = t.includes("`") ? "``" : "`";
    return t ? `${fence}${t}${fence}` : "";
  }
  if (name === "pre") {
    const code = el.querySelector("code");
    let lang = "";
    if (code) for (const c of Array.from(code.classList)) if (c.startsWith("language-")) lang = c.slice(9);
    const t = ((code ?? el).textContent ?? "").replace(/^\n+|\n+$/g, "");
    const fence = t.includes("```") ? "````" : "```";
    return `\n\n${fence}${lang}\n${t}\n${fence}\n\n`;
  }
  if (name === "a") {
    const t = kids().trim();
    const href = el.getAttribute("href") ?? "";
    if (t && href && safeUrl(href)) {
      const title = el.getAttribute("title");
      return `[${t}](${mdUrl(href)}${title ? ` "${title.replace(/"/g, "'")}"` : ""})`;
    }
    return t;
  }
  if (name === "img") {
    const src = el.getAttribute("src") ?? "";
    const alt = el.getAttribute("alt") ?? "";
    return src && safeUrl(src) ? `![${alt}](${mdUrl(src)})` : alt;
  }
  if (name === "ul" || name === "ol") {
    const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li");
    const out = items.map((li, i) => {
      const marker = name === "ol" ? `${i + 1}. ` : "- ";
      const body = convLi(li, depth + 1, [...stack, name]).replace(/^\n+|\n+$/g, "");
      return marker + body.replace(/\n/g, "\n" + " ".repeat(marker.length));
    });
    return (stack.length ? "\n" : "\n\n") + out.join("\n") + (stack.length ? "\n" : "\n\n");
  }
  if (name === "li") return convLi(el, depth, stack);
  if (name === "blockquote") {
    const t = kids().trim();
    return t ? "\n\n" + t.split("\n").map((ln) => (ln.trim() ? "> " + ln : ">")).join("\n") + "\n\n" : "";
  }
  if (name === "table") return convTable(el, depth);
  return kids();
}

const convLi = (li: Element, depth: number, stack: string[]) => Array.from(li.childNodes).map((c) => conv(c, depth + 1, false, stack)).join("").replace(/\n{3,}/g, "\n\n").trim();

function convTable(table: Element, depth: number): string {
  const rows: string[][] = [];
  for (const tr of Array.from(table.querySelectorAll("tr"))) {
    const cells = Array.from(tr.children).filter((c) => ["th", "td"].includes(c.tagName.toLowerCase()))
      .map((td) => Array.from(td.childNodes).map((c) => conv(c, depth + 1)).join("").replace(/\s+/g, " ").trim().replace(/\|/g, "\\|"));
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const full = rows.map((r) => [...r, ...Array(width - r.length).fill("")]);
  return "\n\n" + ["| " + full[0].join(" | ") + " |", "|" + " --- |".repeat(width), ...full.slice(1).map((r) => "| " + r.join(" | ") + " |")].join("\n") + "\n\n";
}

function htmlToMarkdown(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some HTML");
  const doc = new DOMParser().parseFromString(text, "text/html");
  let md = conv(doc.body ?? doc);
  md = md.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().split(PH + "\n").join("  \n").split(PH).join("");
  if (!md) throw E("EMPTY_RESULT", "No readable content was found in this HTML.");
  return R(md + "\n", "converted.md", { note: "Scripts, styles, iframes and unsafe link schemes (javascript:) were dropped." });
}

// ------------------------------------------------------------------------------------------------- minifiers
const BLOCK_TAGS = new Set(["html", "head", "body", "div", "p", "ul", "ol", "li", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "section", "article", "header", "footer",
  "nav", "main", "aside", "form", "h1", "h2", "h3", "h4", "h5", "h6", "meta", "link", "title", "script", "style", "blockquote", "hr", "br", "dl", "dt", "dd",
  "figure", "figcaption", "pre", "select", "option", "fieldset", "legend", "label", "details", "summary", "base", "noscript", "template", "caption", "colgroup", "col"]);
const RAW = ["pre", "textarea", "script", "style"];

function minifyHtml(src: string, keepComments: boolean, inline: boolean): string {
  const out: string[] = [];
  const n = src.length;
  let i = 0;
  const missing = new Set<string>();
  const lower = src.toLowerCase();
  const textBuf: string[] = [];
  let lastTag: string | null = null;
  const flush = (nextTag: string | null) => {
    if (!textBuf.length) return;
    let t = textBuf.join("");
    textBuf.length = 0;
    if (!t.trim()) {
      if ((lastTag && BLOCK_TAGS.has(lastTag)) || (nextTag && BLOCK_TAGS.has(nextTag)) || (lastTag === null && nextTag === null)) return;
      out.push(" ");
      return;
    }
    t = t.replace(/\s+/g, " ");
    if ((lastTag && BLOCK_TAGS.has(lastTag)) || lastTag === null) t = t.trimStart();
    if ((nextTag && BLOCK_TAGS.has(nextTag)) || nextTag === null) t = t.trimEnd();
    out.push(t);
  };
  while (i < n) {
    const j = src.indexOf("<", i);
    if (j < 0) {
      textBuf.push(src.slice(i));
      break;
    }
    if (j > i) textBuf.push(src.slice(i, j));
    i = j;
    if (src.startsWith("<!--", i)) {
      let end = -1;
      if (!missing.has("-->")) {
        end = src.indexOf("-->", i + 4);
        if (end < 0) missing.add("-->");
      }
      if (end < 0) {
        textBuf.push(src.slice(i));
        break;
      }
      const comment = src.slice(i, end + 3);
      if (keepComments || comment.startsWith("<!--[if") || comment.startsWith("<!--<![endif")) {
        flush(null);
        out.push(comment);
      }
      i = end + 3;
      continue;
    }
    const gt = src.indexOf(">", i);
    if (gt < 0) {
      textBuf.push(src.slice(i));
      break;
    }
    const tag = src.slice(i, gt + 1);
    const m = /^<\/?\s*([A-Za-z][A-Za-z0-9:-]*)/.exec(tag);
    const name = m ? m[1].toLowerCase() : "";
    flush(name || "");
    if (RAW.includes(name) && !tag.startsWith("</") && !tag.endsWith("/>")) {
      const close = `</${name}`;
      const end = missing.has(close) ? -1 : lower.indexOf(close, gt + 1);
      if (end < 0) {
        missing.add(close);
        out.push(tag);
        i = gt + 1;
        lastTag = name;
        continue;
      }
      let inner = src.slice(gt + 1, end);
      let endGt = src.indexOf(">", end);
      endGt = endGt < 0 ? n - 1 : endGt;
      if (inline && name === "style") inner = cssmin(inner);
      else if (inline && name === "script" && !/type\s*=\s*["']?(?!text\/javascript|module|application\/javascript)[^"'>\s]/i.test(tag)) {
        try {
          inner = jsmin(inner);
        } catch {
          /* keep as is */
        }
      }
      out.push(tag + inner + src.slice(end, endGt + 1));
      i = endGt + 1;
      lastTag = name;
      continue;
    }
    out.push(/[\n\t]/.test(tag) ? tag.replace(/\s+/g, " ") : tag);
    lastTag = name;
    i = gt + 1;
  }
  flush(null);
  return out.join("").trim();
}

function htmlMinifier(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some HTML");
  const out = minifyHtml(text, o.bool("keepComments", false), o.bool("minifyInline", true));
  const [a, b] = [bytesLen(text), bytesLen(out)];
  return R(out + "\n", "minified.html", { originalBytes: a, minifiedBytes: b, savedPercent: saved(a, b) as unknown as number });
}

function checkBalanced(code: string, kind: "css" | "js") {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const n = code.length;
  for (let i = 0; i < n; i++) {
    const c = code[i];
    if (`"'\``.includes(c) && (kind === "js" || c !== "`")) {
      const q = c;
      i++;
      while (i < n && code[i] !== q) {
        if (code[i] === "\\") i++;
        else if (code[i] === "\n" && q !== "`") break;
        i++;
      }
    } else if (code.startsWith("/*", i)) {
      const e = code.indexOf("*/", i + 2);
      if (e < 0) throw E("INVALID_CODE", "A /* comment is never closed.");
      i = e + 1;
    } else if (kind === "js" && code.startsWith("//", i)) {
      const e = code.indexOf("\n", i);
      i = e < 0 ? n : e;
    } else if ("([{".includes(c)) stack.push(c);
    else if (c in pairs) {
      if (!stack.length || stack.pop() !== pairs[c]) throw E("INVALID_CODE", `Unbalanced '${c}' on line ${code.slice(0, i).split("\n").length}.`);
    }
  }
  if (stack.length) throw E("INVALID_CODE", `A '${stack[stack.length - 1]}' is never closed.`);
}

function cssMinifier(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some CSS");
  checkBalanced(text, "css");
  const out = cssmin(text, o.bool("keepBangComments", false));
  const [a, b] = [bytesLen(text), bytesLen(out)];
  return R(out + "\n", "styles.min.css", { originalBytes: a, minifiedBytes: b, savedPercent: saved(a, b) as unknown as number });
}

function jsMinifier(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some JavaScript");
  checkBalanced(text, "js");
  let out: string;
  try {
    out = jsmin(text, o.bool("keepBangComments", false));
  } catch (e) {
    throw E("INVALID_CODE", e instanceof Error ? e.message : "Invalid JavaScript.");
  }
  const [a, b] = [bytesLen(text), bytesLen(out)];
  return R(out + "\n", "script.min.js", { originalBytes: a, minifiedBytes: b, savedPercent: saved(a, b) as unknown as number, note: "Whitespace and comments were removed; variable names were not shortened." });
}

// ------------------------------------------------------------------------------------------------- colours
const pyFloat = (t: string) => {
  const s = t.trim().replace(/_/g, "");
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) throw new RangeError("bad");
  return Number(s);
};
const pctOrNum = (tok: string, scale: number) => (tok.trim().endsWith("%") ? (pyFloat(tok.trim().slice(0, -1)) / 100) * scale : pyFloat(tok));
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

export function hlsToRgb(h: number, l: number, s: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1.0 + s) : l + s - l * s;
  const m1 = 2.0 * l - m2;
  const v = (hue: number) => {
    hue = pyMod(hue, 1.0);
    if (hue < 1.0 / 6.0) return m1 + (m2 - m1) * hue * 6.0;
    if (hue < 0.5) return m2;
    if (hue < 2.0 / 3.0) return m1 + (m2 - m1) * (2.0 / 3.0 - hue) * 6.0;
    return m1;
  };
  return [v(h + 1.0 / 3.0), v(h), v(h - 1.0 / 3.0)];
}
export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  if (s === 0) return [v, v, v];
  let i = Math.trunc(h * 6.0);
  const f = h * 6.0 - i;
  const [p, q, t] = [v * (1.0 - s), v * (1.0 - s * f), v * (1.0 - s * (1.0 - f))];
  i = i % 6;
  return ([[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]] as [number, number, number][])[i];
}
function hueOf(r: number, g: number, b: number, maxc: number, rangec: number): number {
  const [rc, gc, bc] = [(maxc - r) / rangec, (maxc - g) / rangec, (maxc - b) / rangec];
  const h = r === maxc ? bc - gc : g === maxc ? 2.0 + rc - bc : 4.0 + gc - rc;
  return pyMod(h / 6.0, 1.0);
}
export function rgbToHls(r: number, g: number, b: number): [number, number, number] {
  const [maxc, minc] = [Math.max(r, g, b), Math.min(r, g, b)];
  const sumc = maxc + minc;
  const rangec = maxc - minc;
  const l = sumc / 2.0;
  if (minc === maxc) return [0.0, l, 0.0];
  const s = l <= 0.5 ? rangec / sumc : rangec / (2.0 - maxc - minc);
  return [hueOf(r, g, b, maxc, rangec), l, s];
}
export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const [maxc, minc] = [Math.max(r, g, b), Math.min(r, g, b)];
  const rangec = maxc - minc;
  if (minc === maxc) return [0.0, 0.0, maxc];
  return [hueOf(r, g, b, maxc, rangec), rangec / maxc, maxc];
}

export function parseColor(text: string): [number, number, number, number] {
  let s = text.trim().toLowerCase();
  const bad = () => E("INVALID_COLOR", `'${text.trim().slice(0, 40)}' is not a colour this tool understands.`);
  if (!s || s.length > 200) throw E("INVALID_COLOR", "Enter a colour such as #3366ff, rgb(51, 102, 255), hsl(220, 100%, 60%) or a name like tomato.");
  if (s in NAMED) s = NAMED[s];
  if (s === "transparent") return [0, 0, 0, 0];
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m && (s.startsWith("#") || ([6, 8].includes(m[1].length) && /[a-f]|^\d{6}$/.test(s)))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1.0];
  }
  m = /^(rgba?|hsla?|hsv|hsb|cmyk)?\s*\(?\s*([^()]*?)\s*\)?$/.exec(s);
  if (!m) throw bad();
  const fn = m[1] ?? "rgb";
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  try {
    let alpha = 1.0;
    if (fn === "cmyk") {
      if (parts.length !== 4) throw new RangeError();
      const [c, mm, y, k] = parts.map((p) => clamp(pctOrNum(p, 1.0) / (!p.endsWith("%") && pctOrNum(p, 1.0) > 1 ? 100 : 1), 0, 1));
      return [255 * (1 - c) * (1 - k), 255 * (1 - mm) * (1 - k), 255 * (1 - y) * (1 - k), 1.0];
    }
    if (parts.length !== 3 && parts.length !== 4) throw new RangeError();
    if (parts.length === 4) alpha = clamp(pctOrNum(parts[3], 1.0), 0, 1);
    if (fn === "rgb" || fn === "rgba") {
      const [r, g, b] = parts.slice(0, 3).map((p) => clamp(pctOrNum(p, 255), 0, 255));
      return [r, g, b, alpha];
    }
    const hue = pyMod(pyFloat(parts[0].replace(/[deg]+$/, "")), 360);
    const frac = (p: string) => clamp(pctOrNum(p, 1.0) / (!p.endsWith("%") && pyFloat(p) > 1 ? 100 : 1), 0, 1);
    const [s1, v1] = [frac(parts[1]), frac(parts[2])];
    const [r, g, b] = fn === "hsl" || fn === "hsla" ? hlsToRgb(hue / 360, v1, s1) : hsvToRgb(hue / 360, s1, v1);
    return [r * 255, g * 255, b * 255, alpha];
  } catch (e) {
    if (e instanceof ClientToolError) throw e;
    throw bad();
  }
}

function nearestName(r: number, g: number, b: number): [string, boolean] {
  let [best, bd] = ["", 1e9];
  for (const [n, hx] of Object.entries(NAMED)) {
    const d = (parseInt(hx.slice(1, 3), 16) - r) ** 2 + (parseInt(hx.slice(3, 5), 16) - g) ** 2 + (parseInt(hx.slice(5, 7), 16) - b) ** 2;
    if (d < bd) [best, bd] = [n, d];
  }
  return [best, bd === 0];
}
const h2 = (n: number) => n.toString(16).padStart(2, "0");

function colorConverter(o: Opts): TextOut {
  const [r, g, b, a] = parseColor(textIn(o, "input", true, 300, "a colour"));
  const [ri, gi, bi] = [pyRound(r), pyRound(g), pyRound(b)];
  const [h, l, s] = rgbToHls(r / 255, g / 255, b / 255);
  const [hv, sv, vv] = rgbToHsv(r / 255, g / 255, b / 255);
  const k = 1 - Math.max(r, g, b) / 255;
  const cy = k === 1 ? 0 : (1 - r / 255 - k) / (1 - k);
  const ma = k === 1 ? 0 : (1 - g / 255 - k) / (1 - k);
  const ye = k === 1 ? 0 : (1 - b / 255 - k) / (1 - k);
  const hex6 = `#${h2(ri)}${h2(gi)}${h2(bi)}`;
  const [name, exact] = nearestName(r, g, b);
  const pc = (x: number) => pyRound(x * 100);
  const out = new PyDict([
    ["hex", hex6], ["hexUpper", hex6.toUpperCase()], ["rgb", `rgb(${ri}, ${gi}, ${bi})`], ["hsl", `hsl(${pyRound(h * 360)}, ${pc(s)}%, ${pc(l)}%)`],
    ["hsv", `hsv(${pyRound(hv * 360)}, ${pc(sv)}%, ${pc(vv)}%)`], ["cmyk", `cmyk(${pc(cy)}%, ${pc(ma)}%, ${pc(ye)}%, ${pc(k)}%)`], ["decimal", ri * 65536 + gi * 256 + bi],
    ["cssName", exact ? name : null], ["nearestCssName", name],
  ] as [string, PyVal][]);
  if (a < 1) {
    const ar = pyRound(a, 3);
    out.set("alpha", pf(ar));
    out.set("hex8", hex6 + h2(pyRound(a * 255)));
    out.set("rgba", `rgba(${ri}, ${gi}, ${bi}, ${pyFloatRepr(ar)})`);
    out.set("hsla", `hsla(${pyRound(h * 360)}, ${pc(s)}%, ${pc(l)}%, ${pyFloatRepr(ar)})`);
  }
  return R(dumpJson(out) + "\n", "color.json", { hex: hex6 });
}

export function luminance(r: number, g: number, b: number): number {
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r / 255) + 0.7152 * f(g / 255) + 0.0722 * f(b / 255);
}

function wcagContrastChecker(o: Opts): TextOut {
  let fg = parseColor(o.str("foreground", null, true, null, 200) || "");
  let bg = parseColor(o.str("background", null, true, null, 200) || "");
  if (bg[3] < 1) bg = [bg[0] * bg[3] + 255 * (1 - bg[3]), bg[1] * bg[3] + 255 * (1 - bg[3]), bg[2] * bg[3] + 255 * (1 - bg[3]), 1.0];
  if (fg[3] < 1) fg = [fg[0] * fg[3] + bg[0] * (1 - fg[3]), fg[1] * fg[3] + bg[1] * (1 - fg[3]), fg[2] * fg[3] + bg[2] * (1 - fg[3]), 1.0];
  const [l1, l2] = [luminance(fg[0], fg[1], fg[2]), luminance(bg[0], bg[1], bg[2])];
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const rr = pyRound(ratio, 2);
  const hx = (c: number[]) => "#" + c.slice(0, 3).map((x) => h2(pyRound(x))).join("");
  const checks: [string, boolean][] = [["AA normal text (4.5:1)", ratio >= 4.5], ["AA large text (3:1)", ratio >= 3], ["AAA normal text (7:1)", ratio >= 7], ["AAA large text (4.5:1)", ratio >= 4.5],
    ["UI components and graphics (3:1)", ratio >= 3]];
  const verdict = ratio >= 7 ? "Excellent (AAA)" : ratio >= 4.5 ? "Good (AA)" : ratio >= 3 ? "Only large text passes (AA large)" : "Fails WCAG";
  const report = new PyDict([
    ["foreground", hx(fg)], ["background", hx(bg)], ["contrastRatio", pf(rr)], ["ratioText", `${pyFloatRepr(rr)}:1`], ["verdict", verdict],
    ["results", new PyDict(checks.map(([k, v]) => [k, v ? "pass" : "fail"]))],
  ] as [string, PyVal][]);
  return R(dumpJson(report) + "\n", "contrast.json", { ratio: rr, verdict });
}

// ------------------------------------------------------------------------------------------------- meta tags
const attr = (v: string) => escapeHtml(v.replace(/[\x00-\x1f\x7f]+/g, " ").trim(), true);
function url(v: string, label: string) {
  v = v.trim();
  if (!/^https?:\/\/[^\s<>"']+$/i.test(v)) throw E("INVALID_URL", `${label} must be a full web address starting with http:// or https://.`);
  return v;
}

function metaTagGenerator(o: Opts): TextOut {
  const title = (o.str("title", null, true, null, 300) || "").trim();
  const desc = (o.str("description", "", false, null, 1000) || "").trim();
  const u = o.str("url", "", false, null, 2000) || "";
  const image = o.str("image", "", false, null, 2000) || "";
  const site = o.str("siteName", "", false, null, 200) || "";
  const author = o.str("author", "", false, null, 200) || "";
  const keywords = o.str("keywords", "", false, null, 500) || "";
  const twitter = (o.str("twitterHandle", "", false, null, 50) || "").trim().replace(/^@+/, "");
  const theme = o.str("themeColor", "", false, null, 20) || "";
  const robots = o.choice("robots", ["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"] as const, "index, follow");
  const ogType = o.choice("type", ["website", "article", "profile", "product"] as const, "website");
  const card = o.choice("twitterCard", ["summary_large_image", "summary"] as const, "summary_large_image");
  const locale = (o.str("locale", "", false, null, 20) || "").trim();
  if (twitter && !/^[A-Za-z0-9_]{1,15}$/.test(twitter)) throw E("INVALID_OPTION", "A Twitter/X handle can only use letters, numbers and underscores (max 15).");
  if (theme && !/^#[0-9a-fA-F]{3,8}$/.test(theme.trim())) throw E("INVALID_OPTION", "The theme colour must be a hex colour like #3366ff.");
  if (locale && !/^[A-Za-z]{2,3}([_-][A-Za-z0-9]{2,8})?$/.test(locale)) throw E("INVALID_OPTION", "The locale must look like en_US or km_KH.");
  const lines = ['<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${escapeHtml(title)}</title>`];
  if (desc) lines.push(`<meta name="description" content="${attr(desc)}">`);
  if (keywords) lines.push(`<meta name="keywords" content="${attr(keywords)}">`);
  if (author) lines.push(`<meta name="author" content="${attr(author)}">`);
  lines.push(`<meta name="robots" content="${robots}">`);
  if (theme) lines.push(`<meta name="theme-color" content="${attr(theme)}">`);
  if (u) {
    const uu = url(u, "The page URL");
    if (o.bool("canonical", true)) lines.push(`<link rel="canonical" href="${attr(uu)}">`);
  }
  lines.push("", "<!-- Open Graph -->", `<meta property="og:title" content="${attr(title)}">`, `<meta property="og:type" content="${ogType}">`);
  if (desc) lines.push(`<meta property="og:description" content="${attr(desc)}">`);
  if (u) lines.push(`<meta property="og:url" content="${attr(url(u, "The page URL"))}">`);
  if (image) lines.push(`<meta property="og:image" content="${attr(url(image, "The image URL"))}">`);
  if (site) lines.push(`<meta property="og:site_name" content="${attr(site)}">`);
  if (locale) lines.push(`<meta property="og:locale" content="${attr(locale.replace(/-/g, "_"))}">`);
  lines.push("", "<!-- Twitter / X -->", `<meta name="twitter:card" content="${image ? card : "summary"}">`, `<meta name="twitter:title" content="${attr(title)}">`);
  if (desc) lines.push(`<meta name="twitter:description" content="${attr(desc)}">`);
  if (image) lines.push(`<meta name="twitter:image" content="${attr(url(image, "The image URL"))}">`);
  if (twitter) lines.push(`<meta name="twitter:site" content="@${twitter}">`);
  const warnings: string[] = [];
  if ([...title].length > 60) warnings.push("The title is longer than 60 characters; search engines may cut it off.");
  if (desc && [...desc].length > 160) warnings.push("The description is longer than 160 characters; search engines may cut it off.");
  if (!desc) warnings.push("Add a description: it is what search results usually show under the title.");
  const meta: Record<string, unknown> = { tags: lines.filter((x) => x.startsWith("<meta") || x.startsWith("<link") || x.startsWith("<title")).length };
  if (warnings.length) meta.warnings = warnings;
  return R(lines.join("\n") + "\n", "meta-tags.html", meta as Record<string, string | number>);
}

// ------------------------------------------------------------------------------------------------- SVG optimizer
const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK = "http://www.w3.org/1999/xlink";
const EDITOR_NS = ["inkscape", "sodipodi", "rdf", "purl.org/dc", "creativecommons", "adobe.com", "ns.adobe", "illustrator", "serif.com", "bohemiancoding", "figma"];
const NUM_ATTRS = new Set(["d", "points", "transform", "viewBox", "x", "y", "cx", "cy", "r", "rx", "ry", "x1", "x2", "y1", "y2", "width", "height", "stroke-width", "offset",
  "stroke-miterlimit", "opacity", "fill-opacity", "stroke-opacity", "stdDeviation", "dx", "dy", "gradientTransform", "patternTransform", "stroke-dasharray", "font-size"]);
const DROP_TAGS = new Set(["script", "foreignobject", "iframe", "object", "embed", "audio", "video", "canvas"]);

function roundNumbers(v: string, p: number, stripZero: boolean): string {
  return v.replace(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g, (t) => {
    const x = pyRound(Number(t), p);
    let s = p ? x.toFixed(p).replace(/0+$/, "").replace(/\.$/, "") : String(Math.trunc(x));
    if (s === "-0" || s === "") s = "0";
    if (stripZero) s = s.replace(/^(-?)0\./, "$1.");
    return s;
  });
}

const etAttrEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r/g, "&#13;").replace(/\n/g, "&#10;").replace(/\t/g, "&#09;");
const etTextEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** xml.etree.ElementTree.tostring(root, short_empty_elements=True) with xmlns / xlink registered. */
function etToString(root: Element): string {
  const used = new Set<string>();
  const prefixes = new Map<string, string>([[SVG_NS, ""], [XLINK, "xlink"]]);
  let k = 0;
  const qname = (ns: string | null, local: string) => {
    if (!ns) return local;
    if (!prefixes.has(ns)) prefixes.set(ns, `ns${k++}`);
    used.add(ns);
    const p = prefixes.get(ns)!;
    return p ? `${p}:${local}` : local;
  };
  const walk = (el: Element): string => {
    let s = `<${qname(el.namespaceURI, el.localName)}`;
    for (const a of Array.from(el.attributes)) {
      if (a.name === "xmlns" || a.name.startsWith("xmlns:")) continue;
      s += ` ${qname(a.namespaceURI, a.localName)}="${etAttrEsc(a.value)}"`;
    }
    const kids = Array.from(el.childNodes);
    const text = kids.filter((n) => n.nodeType === 3 || n.nodeType === 4).length && kids[0] && (kids[0].nodeType === 3 || kids[0].nodeType === 4) ? kids[0].nodeValue ?? "" : "";
    const elems = kids.filter((n) => n.nodeType === 1);
    if (!text && !elems.length) return s + " />";
    s += ">" + etTextEsc(text);
    let after = false;
    for (const n of kids) {
      if (n.nodeType === 1) {
        s += walk(n as Element);
        after = true;
      } else if ((n.nodeType === 3 || n.nodeType === 4) && after) s += etTextEsc(n.nodeValue ?? "");
    }
    return s + `</${qname(el.namespaceURI, el.localName)}>`;
  };
  const body = walk(root);
  const decls = [...used].sort((a, b) => (prefixes.get(a)! < prefixes.get(b)! ? -1 : 1)).map((ns) => (prefixes.get(ns) ? ` xmlns:${prefixes.get(ns)}="${ns}"` : ` xmlns="${ns}"`)).join("");
  const firstEnd = body.search(/[\s/>]/);
  return body.slice(0, firstEnd) + decls + body.slice(firstEnd);
}

function svgOptimizer(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some SVG code");
  const root = parseXml(text);
  if (root.localName !== "svg") throw E("INVALID_SVG", "The root element must be <svg>.");
  const pr = o.int("precision", 3, 0, 8);
  const precision = pr === null ? 3 : pr;
  const [rmMeta, rmEmpty, sanitize] = [o.bool("removeMetadata", true), o.bool("removeEmptyGroups", true), o.bool("removeScripts", true)];
  const stats = { elementsRemoved: 0, attributesRemoved: 0 };
  const clean = (el: Element, depth = 0) => {
    if (depth > 200) throw E("INPUT_TOO_LARGE", "The SVG is nested too deeply.");
    for (const child of Array.from(el.children)) {
      const cns = child.namespaceURI ?? "";
      const cl = child.localName;
      if (EDITOR_NS.some((e) => cns.includes(e)) || (sanitize && DROP_TAGS.has(cl.toLowerCase())) || (rmMeta && ["metadata", "title", "desc"].includes(cl))) {
        el.removeChild(child);
        stats.elementsRemoved++;
        continue;
      }
      clean(child, depth + 1);
      if (rmEmpty && cl === "g" && !child.children.length && !(child.textContent ?? "").trim() && !child.hasAttribute("id") && !child.hasAttribute("class")) {
        el.removeChild(child);
        stats.elementsRemoved++;
      }
    }
    for (const a of Array.from(el.attributes)) {
      if (a.name === "xmlns" || a.name.startsWith("xmlns:")) continue;
      const ans = a.namespaceURI ?? "";
      const al = a.localName;
      const v = a.value;
      if (EDITOR_NS.some((e) => ans.includes(e)) || (sanitize && al.toLowerCase().startsWith("on")) || a.name === "xml:space") {
        el.removeAttributeNode(a);
        stats.attributesRemoved++;
        continue;
      }
      if (al === "href" && !v.trim().startsWith("#") && !/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v.trim())) {
        el.removeAttributeNode(a);
        stats.attributesRemoved++;
        continue;
      }
      let nv = v;
      if (/url\(\s*['"]?\s*(?!#)/i.test(v) || /javascript:|expression\(/i.test(v)) nv = v.replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, "none");
      if (NUM_ATTRS.has(al) && !ans) nv = roundNumbers(nv, precision, al === "d" || al === "points").replace(/\s+/g, " ").trim();
      if (nv !== v) a.value = nv;
    }
    for (const n of Array.from(el.childNodes)) if (n.nodeType === 3 && !(n.nodeValue ?? "").trim()) el.removeChild(n);
    if (el.localName === "style") el.textContent = cssmin((el.textContent ?? "").replace(/@import[^;]*;?/gi, "")) || "";
  };
  clean(root);
  const out = etToString(root);
  const [a, b] = [bytesLen(text), bytesLen(out)];
  return R(out + "\n", "optimized.svg", { originalBytes: a, optimizedBytes: b, savedPercent: saved(a, b) as unknown as number, ...stats });
}

// ------------------------------------------------------------------------------------------------- QR
function qrCodeGenerator(o: Opts): TextOut | FileOut {
  const text = textIn(o, "input", true, 4000, "the text or link to encode");
  if (bytesLen(text) > 2000) throw E("INPUT_TOO_LARGE", "A QR code can hold about 2,000 characters at most. Shorten the text.");
  const ec = o.choice("errorCorrection", ["L", "M", "Q", "H"] as const, "M") as Ecc;
  const fmt = o.choice("format", ["png", "svg"] as const, "png");
  const scale = o.int("scale", 8, 1, 40) || 8;
  const b = o.int("border", 4, 0, 20);
  const border = b === null ? 4 : b;
  const colors: Record<string, string> = {};
  for (const [k, d] of [["dark", "#000000"], ["light", "#ffffff"]]) {
    const v = (o.str(k, d, false, null, 20) || d).trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) throw E("INVALID_OPTION", `The ${k} colour must be a hex colour like ${d}.`);
    colors[k] = v;
  }
  let q;
  try {
    q = makeQr(text, ec);
  } catch (e) {
    if (e instanceof QrTooLong) throw E("INPUT_TOO_LARGE", "This text is too long for a QR code at this error-correction level. Shorten it or choose a lower level (L).");
    throw e;
  }
  const w = (q.matrix.length + border * 2) * scale;
  if (w > 4000 && fmt === "png") throw E("INVALID_OPTION", "The image would be larger than 4000 pixels. Lower the scale.");
  if (fmt === "png") {
    const png = matrixPng(q.matrix, scale, border, colors.dark, colors.light);
    return new FileOut(new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" }), "qr-code.png", { version: q.version, errorCorrection: ec, widthPx: w, heightPx: w });
  }
  return R(qrSvg(q, scale, border, colors.dark, colors.light) + "\n", "qr-code.svg", { version: q.version, errorCorrection: ec }, "image/svg+xml");
}

export const WEB_TOOLS: Record<string, (o: Opts) => TextOut | FileOut> = {
  "markdown-to-html": markdownToHtml,
  "html-to-markdown": htmlToMarkdown,
  "html-minifier": htmlMinifier,
  "css-minifier": cssMinifier,
  "js-minifier": jsMinifier,
  "color-converter": colorConverter,
  "wcag-contrast-checker": wcagContrastChecker,
  "meta-tag-generator": metaTagGenerator,
  "svg-optimizer": svgOptimizer,
  "qr-code-generator": qrCodeGenerator,
};
void SVG_NS;
