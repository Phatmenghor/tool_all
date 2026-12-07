/* All 20 Education, Career & Forms Tools (100% browser-side, port of edu_tools.py). */
import { PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/education-career-forms-tools.json";
import { addDays, daysInMonth, iso, parseIsoDate, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { buildPdfDoc, parseHexColor, safeText, wrapLines } from "../shared/pdf-doc";
import { commaNum, formatG, pyFixed, pyRound } from "../shared/py";
import { PyRandom, Rng } from "../shared/py-random";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const MM = 72 / 25.4;
const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const rInt = (x: number) => Number(pyRound(x, 0));
const fN = (x: number, nd: number) => pyFixed(x, nd);
const gFmt = (x: number) => formatG(x, 6);

const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fmtDateLong = (d: Ymd) => `${String(d.d).padStart(2, "0")} ${MONTHS_FULL[d.m - 1]} ${d.y}`;

function parseDate(v: string, label = "The date"): Ymd {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw xErr("INVALID_DATE", `${label} must be YYYY-MM-DD, not '${s.slice(0, 20)}'.`);
  const d = parseIsoDate(s);
  if (!d) throw xErr("INVALID_DATE", `${label} is not a valid date.`);
  return d;
}

function parseNum(v: unknown, label = "A number", lo?: number, hi?: number): number {
  const s = String(v ?? "").trim().replace(/,/g, "").replace(/%$/, "");
  const x = s === "" ? NaN : Number(s);
  if (Number.isNaN(x)) throw xErr("INVALID_NUMBER", `${label} must be a number, not '${String(v).slice(0, 20)}'.`);
  if (!Number.isFinite(x) || (lo !== undefined && x < lo) || (hi !== undefined && x > hi)) {
    throw xErr("INVALID_NUMBER", `${label} must be between ${lo} and ${hi}.`);
  }
  return x;
}

function splitParts(ln: string, n: number, label: string, sep = "|"): string[] {
  const parts = ln.split(sep).map((x) => x.trim());
  if (parts.length < n) throw xErr("INVALID_LINE", `'${ln.slice(0, 40)}' needs ${n} parts separated by ${sep}: ${label}`);
  return parts;
}

const htmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

function csvEncode(rows: string[][]): string {
  return (
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}

function parseTable(raw: string, header = true, minCols = 2, label = "rows") {
  const rows = csvRead(String(raw ?? "").trim()).filter((r) => r.some((c) => c.trim()));
  if (!rows.length) throw xErr("EMPTY_INPUT", `Please paste at least one row of ${label}.`);
  const heads = header ? rows[0].map((c) => c.trim()) : [];
  const data = header ? rows.slice(1) : rows;
  if (!data.length) throw xErr("EMPTY_INPUT", `Please include data rows below the header for ${label}.`);
  if (Math.max(...data.map((r) => r.length)) < minCols) {
    throw xErr("TOO_FEW_COLUMNS", `Expected at least ${minCols} columns in ${label}.`);
  }
  return { heads, rows: data };
}

function findCol(heads: string[], names: string[], required = true): number {
  const low = heads.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  for (const n of names) {
    const i = low.indexOf(n);
    if (i >= 0) return i;
  }
  if (required) throw xErr("MISSING_COLUMN", `Could not find a '${names[0]}' column in: ${heads.join(", ")}`);
  return -1;
}

/* ------------------------------------------------------------------ citations (1, 2) */
type Author = [string, string];
interface Cite {
  type: string;
  authors: Author[];
  year: string;
  month: string;
  day: string;
  title: string;
  container: string;
  publisher: string;
  city: string;
  edition: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  accessed: string;
}

function parseAuthor(s: string): Author | null {
  const t = s.trim();
  if (!t) return null;
  if (t.includes(",")) {
    const idx = t.indexOf(",");
    return [t.slice(0, idx).trim(), t.slice(idx + 1).trim()];
  }
  const bits = t.split(/\s+/);
  return bits.length > 1 ? [bits[bits.length - 1].trim(), bits.slice(0, -1).join(" ").trim()] : [t, ""];
}

function initials(first: string): string {
  return first
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      w
        .split("-")
        .filter(Boolean)
        .map((x) => `${x[0].toUpperCase()}.`)
        .join("-"),
    )
    .join(" ");
}

const fmtPages = (s: string) => s.trim().replace(/\s*[-\u2013\u2014]+\s*/g, "\u2013");
const trimDot = (s: string) => (s ? s.trim().replace(/\.+$/, "") : "");
const tailDot = (s: string) => {
  const t = s.trim();
  return !t || ".?!".includes(t[t.length - 1]) ? t : `${t}.`;
};
const citeLink = (c: Cite) => {
  if (c.doi) {
    const d = c.doi.trim();
    return d.startsWith("http") ? d : `https://doi.org/${d.replace(/^doi:\s*/i, "")}`;
  }
  return c.url.trim();
};
const joinParts = (parts: string[], sep = " ") => parts.filter(Boolean).join(sep);
const pubBlock = (c: Cite) => (c.city && c.publisher ? `${c.city}: ${c.publisher}` : c.publisher || c.city);

function fmtApa(c: Cite): string {
  let names = c.authors.map((a) => `${a[0]}, ${initials(a[1])}`.trim().replace(/,$/, ""));
  if (names.length > 20) names = [...names.slice(0, 19), `... ${names[names.length - 1]}`];
  const ats = names.length > 1 ? `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}` : names[0] || "";
  const t = c.type;
  const date = `(${c.year || "n.d."}${t === "website" && c.month ? `, ${c.month} ${c.day}`.trimEnd() : ""}).`;
  let body: string;
  if (t === "book") {
    body = joinParts([`*${trimDot(c.title)}*${c.edition ? ` (${c.edition} ed.)` : ""}.`, tailDot(c.publisher)]);
  } else if (t === "article") {
    const vol = c.volume ? `, *${c.volume}*` : "";
    const iss = c.issue ? `(${c.issue})` : "";
    const pg = c.pages ? `, ${fmtPages(c.pages)}` : "";
    body = `${tailDot(c.title)} *${c.container}*${vol}${iss}${pg}.`;
  } else {
    body = tailDot(c.title) + (c.container ? ` *${c.container}*.` : "");
  }
  return joinParts([ats ? tailDot(ats) : "", date, body, citeLink(c)]);
}

function mlaAuthors(au: Author[]): string {
  if (!au.length) return "";
  if (au.length === 1) return `${au[0][0]}, ${au[0][1]}`.trim().replace(/,$/, "");
  if (au.length === 2) return `${au[0][0]}, ${au[0][1]}, and ${au[1][1]} ${au[1][0]}`;
  return `${au[0][0]}, ${au[0][1]}, et al.`;
}

function fmtMla(c: Cite): string {
  const a = mlaAuthors(c.authors);
  const lead = a ? tailDot(a) : "";
  if (c.type === "book") {
    return joinParts([lead, `*${trimDot(c.title)}*.${c.edition ? ` ${c.edition} ed.,` : ""}`, `${joinParts([c.publisher, c.year], ", ")}.`]);
  }
  const link = citeLink(c);
  if (c.type === "article") {
    const parts = [
      `*${c.container}*`,
      ...(c.volume ? [`vol. ${c.volume}`] : []),
      ...(c.issue ? [`no. ${c.issue}`] : []),
      ...(c.year ? [c.year] : []),
      ...(c.pages ? [`pp. ${fmtPages(c.pages)}`] : []),
    ];
    return joinParts([lead, `"${tailDot(c.title)}"`, `${parts.join(", ")}.`, link ? tailDot(link) : ""]);
  }
  const date = joinParts([c.day, c.month, c.year]);
  const acc = c.accessed ? `Accessed ${c.accessed}.` : "";
  return joinParts([lead, `"${tailDot(c.title)}"`, (c.container ? `*${c.container}*, ` : "") + date + (link ? "," : "."), link ? `${link}.` : "", acc]);
}

function fmtChicago(c: Cite): string {
  const au = c.authors;
  let ats = "";
  if (au.length === 1) ats = `${au[0][0]}, ${au[0][1]}`;
  else if (au.length > 1) {
    ats = `${[`${au[0][0]}, ${au[0][1]}`, ...au.slice(1, -1).map((a) => `${a[1]} ${a[0]}`)].join(", ")}, and ${au[au.length - 1][1]} ${au[au.length - 1][0]}`;
  }
  const lead = ats ? tailDot(ats.trim().replace(/,$/, "")) : "";
  const link = citeLink(c);
  if (c.type === "book") {
    return joinParts([lead, `*${trimDot(c.title)}*.${c.edition ? ` ${c.edition} ed.` : ""}`, `${joinParts([pubBlock(c), c.year], ", ")}.`]);
  }
  if (c.type === "article") {
    const vol = c.volume ? ` ${c.volume}${c.issue ? `, no. ${c.issue}` : ""}` : "";
    return joinParts([
      lead,
      `"${tailDot(c.title)}"`,
      `*${c.container}*${vol}${c.year ? ` (${c.year})` : ""}${c.pages ? `: ${fmtPages(c.pages)}` : ""}.`,
      link ? tailDot(link) : "",
    ]);
  }
  const date = joinParts([c.month, c.day ? `${c.day},` : "", c.year]);
  return joinParts([lead, `"${tailDot(c.title)}"`, c.container ? `${c.container}.` : "", date ? `${date}.` : "", link ? tailDot(link) : ""]);
}

function fmtIeee(c: Cite): string {
  const names = c.authors.map((a) => `${initials(a[1])} ${a[0]}`.trim());
  const ats =
    names.length > 6
      ? `${names[0]} et al.`
      : names.length > 2
        ? `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`
        : names.join(" and ");
  const link = citeLink(c);
  if (c.type === "book") {
    return joinParts([ats ? `${ats},` : "", `*${trimDot(c.title)}*,${c.edition ? ` ${c.edition} ed.` : ""}`, `${joinParts([pubBlock(c), c.year], ", ")}.`]);
  }
  if (c.type === "article") {
    const parts = [
      `*${c.container}*`,
      ...(c.volume ? [`vol. ${c.volume}`] : []),
      ...(c.issue ? [`no. ${c.issue}`] : []),
      ...(c.pages ? [`pp. ${fmtPages(c.pages)}`] : []),
      ...(c.year ? [c.year] : []),
    ];
    const doi = c.doi ? `, doi: ${c.doi.replace(/^https?:\/\/doi\.org\//, "")}` : "";
    return joinParts([ats ? `${ats},` : "", `"${trimDot(c.title)},"`, `${parts.join(", ")}${doi}.`]);
  }
  const acc = c.accessed ? ` (accessed ${c.accessed}).` : "";
  return joinParts([ats ? `${ats}.` : "", `"${tailDot(c.title)}"`, c.container ? `${c.container}.` : "", link ? `[Online]. Available: ${link}${acc}` : ""]);
}

function fmtHarvard(c: Cite): string {
  const names = c.authors.map((a) => `${a[0]}, ${initials(a[1])}`.trim().replace(/,$/, ""));
  let ats = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] || "";
  if (names.length > 3) ats = `${names[0]} et al.`;
  const lead = joinParts([ats, `(${c.year || "n.d."})`]);
  const link = citeLink(c);
  if (c.type === "book") {
    return joinParts([lead, `*${trimDot(c.title)}*.${c.edition ? ` ${c.edition} edn.` : ""}`, pubBlock(c) ? `${pubBlock(c)}.` : ""]);
  }
  if (c.type === "article") {
    const vol = c.volume ? `, ${c.volume}${c.issue ? `(${c.issue})` : ""}` : "";
    const end = c.doi ? `doi:${c.doi.replace(/^https?:\/\/doi\.org\//, "")}.` : link ? `Available at: ${link}.` : "";
    return joinParts([lead, `'${trimDot(c.title)}',`, `*${c.container}*${vol}${c.pages ? `, pp. ${fmtPages(c.pages)}` : ""}.`, end]);
  }
  const acc = c.accessed ? ` (Accessed: ${c.accessed})` : "";
  return joinParts([lead, `*${trimDot(c.title)}*.${c.container ? ` ${c.container}.` : ""}`, link ? `Available at: ${link}${acc}.` : ""]);
}

function bibKey(c: Cite): string {
  const la = c.authors.length ? c.authors[0][0] : "anon";
  const words = c.title.replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean);
  const w = words[0] ?? "x";
  const k = (la + c.year + w).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  return k || "ref";
}

function fmtBibtex(c: Cite, key?: string): string {
  const et = c.type === "book" ? "book" : c.type === "article" ? "article" : "misc";
  const escB = (s: string) => s.replace(/([&%$#_])/g, "\\$1");
  const f: [string, string][] = [];
  if (c.authors.length) f.push(["author", c.authors.map((a) => `${a[0]}, ${a[1]}`.trim().replace(/,$/, "")).join(" and ")]);
  f.push(["title", c.title]);
  if (c.type === "article") {
    f.push(["journal", c.container], ["year", c.year], ["volume", c.volume], ["number", c.issue], ["pages", c.pages.replace(/\s*[-\u2013\u2014]+\s*/g, "--")], ["doi", c.doi.replace(/^https?:\/\/doi\.org\//, "")]);
  } else if (c.type === "book") {
    f.push(["publisher", c.publisher], ["address", c.city], ["year", c.year], ["edition", c.edition]);
  } else {
    f.push(["howpublished", c.container], ["year", c.year], ["url", c.url], ["note", c.accessed ? `Accessed ${c.accessed}` : ""]);
  }
  const body = f.filter(([, v]) => Boolean(v)).map(([k, v]) => `  ${k} = {${k === "url" || k === "doi" ? v : escB(v)}}`).join(",\n");
  return `@${et}{${key || bibKey(c)},\n${body}\n}`;
}

const STYLES: [string, (c: Cite) => string][] = [
  ["apa", fmtApa],
  ["mla", fmtMla],
  ["chicago", fmtChicago],
  ["ieee", fmtIeee],
  ["harvard", fmtHarvard],
];
const CITE_KEYS = ["year", "month", "day", "title", "container", "publisher", "city", "edition", "volume", "issue", "pages", "doi", "url", "accessed"] as const;

function normCite(raw: Record<string, unknown>): Cite {
  const out: Record<string, unknown> = { type: raw.type, authors: raw.authors };
  for (const k of CITE_KEYS) out[k] = String(raw[k] ?? "").trim();
  return out as unknown as Cite;
}

function parseBibtex(src: string): [string, string, Record<string, string>][] {
  const out: [string, string, Record<string, string>][] = [];
  let i = 0;
  const n = src.length;
  const head = /@(\w+)\s*\{/gs;
  while (true) {
    head.lastIndex = i;
    const m = head.exec(src);
    if (!m) break;
    const et = m[1].toLowerCase();
    const j = head.lastIndex;
    let depth = 1;
    let k = j;
    while (k < n && depth) {
      const ch = src[k];
      if (ch === "\\") {
        k += 2;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      k++;
    }
    const body = src.slice(j, k - 1);
    i = k;
    if (et === "comment" || et === "preamble" || et === "string") continue;
    const comma = body.indexOf(",");
    const key = (comma >= 0 ? body.slice(0, comma) : body).trim();
    const rest = comma >= 0 ? body.slice(comma + 1) : "";
    const fields: Record<string, string> = {};
    let pos = 0;
    const fm = /\s*([A-Za-z][\w-]*)\s*=\s*/y;
    while (pos < rest.length) {
      fm.lastIndex = pos;
      const mm = fm.exec(rest);
      if (!mm) break;
      pos = fm.lastIndex;
      if (pos >= rest.length) break;
      let val: string;
      if (rest[pos] === "{") {
        let d2 = 1;
        let q = pos + 1;
        while (q < rest.length && d2) {
          if (rest[q] === "{") d2++;
          else if (rest[q] === "}") d2--;
          q++;
        }
        val = rest.slice(pos + 1, q - 1);
        pos = q;
      } else if (rest[pos] === '"') {
        let q = pos + 1;
        while (q < rest.length && !(rest[q] === '"' && rest[q - 1] !== "\\")) q++;
        val = rest.slice(pos + 1, q);
        pos = q + 1;
      } else {
        let q = pos;
        while (q < rest.length && rest[q] !== "," && rest[q] !== "\n") q++;
        val = rest.slice(pos, q).trim();
        pos = q;
      }
      fields[mm[1].toLowerCase()] = val
        .replace(/\\&/g, "&")
        .replace(/\\%/g, "%")
        .replace(/\\_/g, "_")
        .replace(/[{}]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const cm = /\s*,?/y;
      cm.lastIndex = pos;
      const cmMatch = cm.exec(rest);
      if (cmMatch) pos = cm.lastIndex;
    }
    out.push([et, key, fields]);
  }
  return out;
}

/* ------------------------------------------------------------------ quiz / docx / pdf helpers */
interface QuizItem {
  q: string;
  c: [string, boolean][];
  ans: string | null;
}

function parseQuiz(raw: string): QuizItem[] {
  const qs: QuizItem[] = [];
  let cur: QuizItem | null = null;
  for (const ln of raw.replace(/\r/g, "").split("\n")) {
    const s = ln.trim();
    if (!s) continue;
    const mc = /^([A-Za-z])[).:]\s+(.*)$/.exec(s);
    const mq = /^(?:Q\s*)?(\d+)[).:]\s+(.*)$/i.exec(s);
    const ma = /^answer\s*[:=]\s*([A-Za-z])/i.exec(s);
    if (mq) {
      cur = { q: mq[2].trim(), c: [], ans: null };
      qs.push(cur);
    } else if (ma && cur) {
      cur.ans = ma[1].toUpperCase();
    } else if (mc && cur) {
      const t = mc[2].trim();
      cur.c.push([t.replace(/\*+$/, "").trim(), t.endsWith("*")]);
    } else if (cur && !cur.c.length) {
      cur.q += ` ${s}`;
    }
  }
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    if (q.c.length < 2) throw xErr("INVALID_QUESTION", `Question ${i + 1} needs at least two choices like 'A) text'.`);
    if (q.ans) {
      const idx = q.ans.charCodeAt(0) - 65;
      if (idx < 0 || idx >= q.c.length) throw xErr("INVALID_ANSWER", `Question ${i + 1}: the answer ${q.ans} is not one of the choices.`);
      q.c = q.c.map(([t], j) => [t, j === idx]);
    }
    const n = q.c.filter(([, ok]) => ok).length;
    if (n !== 1) {
      throw xErr("INVALID_ANSWER", `Question ${i + 1} must have exactly one correct answer (mark it with * after the choice or add 'Answer: B'). Found ${n}.`);
    }
  }
  if (!qs.length) throw xErr("EMPTY_INPUT", "No questions were found. Start each question with 1. or Q1.");
  return qs;
}

async function buildExamPdf(title: string, version: string, qs: { q: string; c: [string, boolean][] }[], paper: string, nameLine: boolean): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safeText(`${title} - Version ${version}`));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = paper === "LETTER" ? [612, 792] : [595.28, 841.89];
  const m = 20 * MM;
  let page = pdf.addPage([W, H]);
  let y = H - 18 * MM;
  const need = (h: number) => {
    if (y - h < 18 * MM) {
      page = pdf.addPage([W, H]);
      y = H - 18 * MM;
    }
  };
  page.drawText(safeText(`${title} - Version ${version}`), { x: m, y: y - 16, size: 16, font: bold, color: rgb(0.07, 0.07, 0.07) });
  y -= 24;
  if (nameLine) {
    page.drawText("Name: ______________________________   Date: ______________   Score: ______", { x: m, y: y - 10, size: 10.5, font, color: rgb(0.07, 0.07, 0.07) });
    y -= 24;
  }
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    const qLines = wrapLines(`${i + 1}. ${q.q}`, bold, 10.5, W - 2 * m);
    need(qLines.length * 14 + q.c.length * 14 + 7);
    for (const ln of qLines) {
      page.drawText(ln, { x: m, y: y - 10, size: 10.5, font: bold, color: rgb(0.07, 0.07, 0.07) });
      y -= 14;
    }
    for (let j = 0; j < q.c.length; j++) {
      const chLines = wrapLines(`${String.fromCharCode(65 + j)}. ${q.c[j][0]}`, font, 10.5, W - 2 * m - 14);
      for (const ln of chLines) {
        page.drawText(ln, { x: m + 14, y: y - 10, size: 10.5, font, color: rgb(0.07, 0.07, 0.07) });
        y -= 14;
      }
    }
    y -= 7;
  }
  return pdf.save();
}

function parseBlocks(raw: string) {
  const out: { head: string[]; bullets: string[] }[] = [];
  let cur: { head: string[]; bullets: string[] } | null = null;
  for (const ln of raw.replace(/\r/g, "").split("\n")) {
    const s = ln.trim();
    if (!s) {
      cur = null;
      continue;
    }
    if ((s.startsWith("-") || s.startsWith("\u2022") || s.startsWith("*")) && cur) {
      cur.bullets.push(s.replace(/^[-\u2022* ]+/, "").trim());
    } else {
      cur = { head: ln.split("|").map((x) => x.trim()), bullets: [] };
      out.push(cur);
    }
  }
  return out;
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function buildResumeDocx(r: {
  name: string;
  headline: string;
  contact: string;
  sections: [string, string, unknown][];
}): Promise<Blob> {
  const pXml = (runs: string, spacingAfter = 100) =>
    `<w:p><w:pPr><w:spacing w:after="${spacingAfter}"/></w:pPr>${runs}</w:p>`;
  const rXml = (text: string, opts: { bold?: boolean; size?: number } = {}) =>
    `<w:r><w:rPr>${opts.bold ? "<w:b/>" : ""}${opts.size ? `<w:sz w:val="${opts.size * 2}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;

  const body: string[] = [pXml(rXml(r.name, { bold: true, size: 20 }))];
  if (r.headline) body.push(pXml(rXml(r.headline)));
  if (r.contact) body.push(pXml(rXml(r.contact)));
  for (const [title, kind, val] of r.sections) {
    body.push(`<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:spacing w:before="160" w:after="60"/></w:pPr>${rXml(title[0] + title.slice(1).toLowerCase(), { bold: true, size: 12 })}</w:p>`);
    if (kind === "p") body.push(pXml(rXml(String(val))));
    else if (kind === "l") {
      for (const x of val as string[]) body.push(pXml(rXml(`\u2022 ${x}`), 60));
    } else {
      for (const b of val as { head: string[]; bullets: string[] }[]) {
        const rest = b.head.slice(2).filter(Boolean).join(" | ");
        body.push(pXml(rXml(b.head.slice(0, 2).filter(Boolean).join(" - "), { bold: true }) + (rest ? rXml(`  ${rest}`) : ""), 60));
        for (const bl of b.bullets) body.push(pXml(rXml(`  \u2022 ${bl}`), 40));
      }
    }
  }
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

function addMonths(a: Ymd, months: number): Ymd {
  const mo = a.m - 1 + months;
  const y = a.y + Math.floor(mo / 12);
  const m = (((mo % 12) + 12) % 12) + 1;
  return { y, m, d: Math.min(a.d, daysInMonth(y, m)) };
}

function ymdDiff(a: Ymd, b: Ymd): [number, number, number] {
  const months = (b.y - a.y) * 12 + b.m - a.m - (b.d < a.d ? 1 : 0);
  const y = Math.floor(months / 12);
  const m = months % 12;
  const anchor = addMonths(a, months);
  return [y, m, toOrdinal(b) - toOrdinal(anchor)];
}

export const EDU_ENGINES = xkitEngine(catalog, {
  "citation-reference-generator": (p) => {
    const au = linesOf(p.authors, 40).map(parseAuthor).filter((x): x is Author => x !== null);
    if (!String(p.title).trim()) throw xErr("MISSING_TITLE", "Please enter the title of the source.");
    if (p.type === "article" && !String(p.container).trim()) throw xErr("MISSING_JOURNAL", "A journal article needs the journal name.");
    if (String(p.url).trim() && !/^https?:\/\//i.test(String(p.url).trim())) {
      throw xErr("INVALID_URL", "The URL must start with http:// or https://.");
    }
    const c = normCite({ ...p, type: p.type, authors: au });
    const d: Record<string, unknown> = {
      answer: `${au.length} author(s), ${p.type}, ${c.year || "no year"}`,
      note: "Words between *asterisks* should be set in italics in your document.",
    };
    for (const [k, fn] of STYLES) d[k] = fn(c);
    d.bibtex = fmtBibtex(c);
    return d;
  },

  "bibtex-formatter-converter": (p) => {
    let ents = parseBibtex(p.bib);
    if (!ents.length) throw xErr("NO_ENTRIES", "No BibTeX entries were found. Each entry starts with @article{key, ...}.");
    if (ents.length > 500) throw xErr("TOO_MANY_ENTRIES", "The limit is 500 entries.");
    const warns: string[] = [];
    const seen = new Set<string>();
    for (const [, key, f] of ents) {
      if (seen.has(key)) warns.push(`Duplicate key '${key}'.`);
      seen.add(key);
      if (!f.title) warns.push(`'${key}' has no title.`);
      if (!f.author && !f.editor) warns.push(`'${key}' has no author.`);
    }
    if (p.sort) ents = [...ents].sort((a, b) => a[1].toLowerCase().localeCompare(b[1].toLowerCase()));
    const asCite = (et: string, f: Record<string, string>) => {
      const t = ["article", "inproceedings", "incollection"].includes(et)
        ? "article"
        : ["book", "phdthesis", "mastersthesis", "techreport", "proceedings"].includes(et)
          ? "book"
          : "website";
      const au = (f.author || f.editor || "").split(/\s+and\s+/).map(parseAuthor).filter((x): x is Author => x !== null);
      return normCite({
        type: t,
        authors: au,
        year: f.year || "",
        month: f.month || "",
        day: f.day || "",
        title: f.title || "",
        container: f.journal || f.booktitle || f.howpublished || f.site || "",
        publisher: f.publisher || f.institution || f.school || "",
        city: f.address || "",
        edition: f.edition || "",
        volume: f.volume || "",
        issue: f.number || "",
        pages: f.pages || "",
        doi: f.doi || "",
        url: f.url || "",
        accessed: f.urldate || "",
      });
    };
    const meta: Record<string, unknown> = {
      entries: ents.length,
      warnings: warns.length,
      ...(warns.length ? { warningList: warns.slice(0, 10).join(" ") } : {}),
    };
    if (p.to === "clean") {
      const order = ["author", "editor", "title", "journal", "booktitle", "publisher", "address", "year", "volume", "number", "pages", "edition", "doi", "url"];
      const outs = ents.map(([et, key, f]) => {
        const keys = [...order.filter((k) => k in f), ...Object.keys(f).filter((k) => !order.includes(k)).sort()];
        return `@${et}{${key},\n${keys.map((k) => `  ${k} = {${f[k]}}`).join(",\n")}\n}`;
      });
      return new FileOut(new Blob([`${outs.join("\n\n")}\n`], { type: "application/x-bibtex" }), "references.bib", meta);
    }
    if (p.to === "json") {
      const body = JSON.stringify(ents.map(([et, key, f]) => ({ type: et, key, ...f })), null, 2);
      return new FileOut(new Blob([body], { type: "application/json" }), "references.json", meta);
    }
    const fn = STYLES.find(([k]) => k === p.to)![1];
    let lines = ents.map(([et, , f]) => fn(asCite(et, f)));
    if (p.to === "ieee") lines = lines.map((x, i) => `[${i + 1}] ${x}`);
    return new TextOut(`${lines.join("\n\n")}\n`, `references-${p.to}.txt`, "text/plain", meta);
  },

  "quiz-exam-randomizer-pdf": async (p) => {
    const qs = parseQuiz(p.questions);
    if (qs.length > 200) throw xErr("TOO_MANY_QUESTIONS", "The limit is 200 questions.");
    const rng = new Rng(new PyRandom(p.seed), false);
    const zip = new JSZip();
    const keyRows: [string, [number, number, string, string][]][] = [];
    for (let v = 0; v < p.versions; v++) {
      const letter = String.fromCharCode(65 + v);
      const order = Array.from({ length: qs.length }, (_, i) => i);
      if (p.shuffle_questions) rng.shuffle(order);
      const ver = order.map((oi) => {
        const ch = [...qs[oi].c] as [string, boolean][];
        if (p.shuffle_choices) rng.shuffle(ch);
        return { q: qs[oi].q, c: ch, orig: oi + 1 };
      });
      zip.file(`exam-${letter}.pdf`, await buildExamPdf(p.title, letter, ver, p.paper, p.name_line));
      keyRows.push([
        letter,
        ver.map((q, i) => {
          const idx = q.c.findIndex(([, ok]) => ok);
          return [i + 1, q.orig, String.fromCharCode(65 + idx), q.c[idx][0]];
        }),
      ]);
    }
    const kPdf = await PDFDocument.create();
    const kFont = await kPdf.embedFont(StandardFonts.Helvetica);
    const kBold = await kPdf.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    let page = kPdf.addPage([W, H]);
    let y = H - 20 * MM;
    page.drawText(safeText(`${p.title} - Answer key`), { x: 20 * MM, y, size: 16, font: kBold });
    y -= 24;
    for (const [letter, rows] of keyRows) {
      if (y < 40 * MM) {
        page = kPdf.addPage([W, H]);
        y = H - 20 * MM;
      }
      page.drawText(`Version ${letter}`, { x: 20 * MM, y, size: 12, font: kBold });
      y -= 16;
      for (const [qn, orig, ans, txt] of rows) {
        if (y < 20 * MM) {
          page = kPdf.addPage([W, H]);
          y = H - 20 * MM;
        }
        page.drawText(safeText(`${qn}. ${ans}   (original question ${orig}: ${txt.slice(0, 60)})`), { x: 22 * MM, y, size: 10, font: kFont });
        y -= 13;
      }
      y -= 8;
    }
    zip.file("answer-key.pdf", await kPdf.save());
    const blob = await zip.generateAsync({ type: "blob" });
    return new FileOut(blob, "exam-versions.zip", { questions: qs.length, versions: p.versions, files: p.versions + 1 });
  },

  "anki-flashcard-csv-tsv-builder": (p) => {
    const cards: [string, string, string][] = [];
    const lns = linesOf(p.cards, 2000);
    for (let i = 0; i < lns.length; i++) {
      const ln = lns[i];
      const sep = ln.includes("|") ? "|" : ln.includes("\t") ? "\t" : ",";
      const parts: string[] = [];
      let rem = ln;
      for (let k = 0; k < 2; k++) {
        const idx = rem.indexOf(sep);
        if (idx < 0) break;
        parts.push(rem.slice(0, idx));
        rem = rem.slice(idx + 1);
      }
      parts.push(rem);
      const clean = parts.map((x) => x.trim().replace(/^"+|"+$/g, ""));
      if (clean.length < 2 || !clean[0] || !clean[1]) {
        throw xErr("INVALID_CARD", `Line ${i + 1} ('${ln.slice(0, 40)}') needs a question and an answer, like: Question | Answer | tag`);
      }
      cards.push([clean[0], clean[1], clean.length > 2 ? clean[2].replace(/ /g, "_") : ""]);
    }
    if (!cards.length) throw xErr("EMPTY_INPUT", "Please add at least one card.");
    const seen = new Set<string>();
    let dup = 0;
    for (const [q] of cards) {
      if (seen.has(q.toLowerCase())) dup++;
      seen.add(q.toLowerCase());
    }
    const cell = (s: string) => {
      const t = s.replace(/\t/g, " ").replace(/\\n/g, "\n");
      return p.html_breaks && p.target === "anki" ? t.replace(/\n/g, "<br>") : t.replace(/\n/g, " ");
    };
    const rows = cards.map(([a, b, t]) => (p.target === "anki" ? [cell(a), cell(b), t] : [cell(a), cell(b)]));
    const tsv = `${rows.map((r) => r.join("\t")).join("\n")}\n`;
    const fw = cards.map(([a]) => a.trim().split(/\s+/).filter(Boolean).length);
    const bw = cards.map(([, b]) => b.trim().split(/\s+/).filter(Boolean).length);
    const perDay = Math.ceil(cards.length / p.days);
    const stats = {
      cards: cards.length,
      duplicateFronts: dup,
      avgWordsFront: rPy(fw.reduce((a, b) => a + b, 0) / fw.length, 1),
      avgWordsBack: rPy(bw.reduce((a, b) => a + b, 0) / bw.length, 1),
      longestBackWords: Math.max(...bw),
      newCardsPerDay: perDay,
      firstDayMinutes: rPy((perDay * p.seconds * 3) / 60, 1),
      estimatedTotalMinutes: rPy((cards.length * 4 * p.seconds) / 60, 1),
      tags: new Set(cards.map(([, , t]) => t).filter(Boolean)).size,
    };
    if (p.format === "tsv") return new TextOut(tsv, "flashcards.tsv", "text/tab-separated-values", stats);
    if (p.format === "csv") return new TextOut(csvEncode(rows), "flashcards.csv", "text/csv", stats);
    const how =
      p.target === "anki"
        ? "Anki: File > Import, choose the saved .tsv file, set the field separator to Tab and allow HTML."
        : "Quizlet: Create > Import, paste the text and choose Tab between term and definition.";
    return { answer: `${cards.length} cards, about ${perDay} new cards per day`, ...stats, howToImport: how, importText: tsv.trimEnd() };
  },

  "study-schedule-exam-planner": (p) => {
    const start = parseDate(p.start, "The start date");
    const subs: { name: string; exam: Ymd; dif: number; need: number; left: number; got: number }[] = [];
    const lns = linesOf(p.subjects, 30);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | exam date | difficulty.`);
      const ex = parseDate(parts[1], `The exam date on line ${i + 1}`);
      if (toOrdinal(ex) <= toOrdinal(start)) throw xErr("INVALID_DATES", `The exam for '${parts[0].slice(0, 20)}' is on or before the start date.`);
      const dif = parseNum(parts[2], `Difficulty on line ${i + 1}`, 1, 5);
      const need = parts.length > 3 && parts[3] ? parseNum(parts[3], `Hours needed on line ${i + 1}`, 0.5, 1000) : dif * 5;
      subs.push({ name: parts[0], exam: ex, dif, need, left: need, got: 0.0 });
    }
    if (!subs.length) throw xErr("EMPTY_INPUT", "Please add at least one subject.");
    const lastOrd = Math.max(...subs.map((s) => toOrdinal(s.exam)));
    if (lastOrd - toOrdinal(start) > 365) throw xErr("TOO_LONG", "The plan can cover at most one year.");
    const restMap: Record<string, number[]> = { none: [], sun: [6], sat: [5], both: [5, 6] };
    const rest = restMap[p.rest];
    const days: Record<string, unknown>[] = [];
    let d = start;
    while (toOrdinal(d) < lastOrd) {
      const plan: Record<string, number> = {};
      if (!rest.includes(weekday(d))) {
        const slots = Math.trunc(p.hours * 2);
        for (let step = 0; step < slots; step++) {
          const act = subs.filter((s) => toOrdinal(s.exam) > toOrdinal(d) && s.left > 1e-9 && (plan[s.name] ?? 0) < p.max_per_subject - 1e-9);
          if (!act.length) break;
          let best = act[0];
          let bestU = -Infinity;
          for (const s of act) {
            const diffD = toOrdinal(s.exam) - toOrdinal(d);
            let availDays = 0;
            for (let k = 0; k < diffD; k++) {
              if (!rest.includes(weekday(addDays(d, k)))) availDays++;
            }
            const u = (s.left / Math.max(availDays, 1)) * (0.8 + s.dif / 10);
            if (u > bestU) {
              bestU = u;
              best = s;
            }
          }
          const take = Math.min(0.5, best.left);
          best.left -= take;
          best.got += take;
          plan[best.name] = (plan[best.name] ?? 0) + take;
        }
      }
      const nextOrd = toOrdinal(d) + 1;
      const exams = subs.filter((s) => toOrdinal(s.exam) === nextOrd).map((s) => s.name);
      const totH = Object.values(plan).reduce((a, b) => a + b, 0);
      days.push({
        date: iso(d),
        day: WDAYS_SHORT[weekday(d)],
        plan: Object.entries(plan).map(([k, v]) => `${k} ${gFmt(v)}h`).join("; ") || (rest.includes(weekday(d)) ? "rest day" : "free"),
        "total hours": gFmt(totH),
        tomorrow: exams.length ? `Exam: ${exams.join(", ")}` : "",
      });
      d = addDays(d, 1);
    }
    const summ = [...subs]
      .sort((a, b) => toOrdinal(a.exam) - toOrdinal(b.exam))
      .map((s) => ({
        subject: s.name,
        exam: iso(s.exam),
        "hours needed": gFmt(s.need),
        "hours planned": gFmt(s.got),
        shortfall: s.left > 1e-9 ? gFmt(s.left) : "none",
      }));
    const short = subs.reduce((a, s) => a + s.left, 0);
    return {
      answer: short < 1e-9 ? "Every subject fits in your time" : `${gFmt(short)} hours do not fit: add study hours or move something`,
      daysPlanned: days.length,
      totalStudyHours: gFmt(subs.reduce((a, s) => a + s.got, 0)),
      shortfallHours: gFmt(short),
      subjects: summ,
      dailyPlan: days,
    };
  },

  "weighted-final-grade-needed-calculator": (p) => {
    let got = 0.0;
    let wsum = 0.0;
    const rows: Record<string, unknown>[] = [];
    const lns = linesOf(p.grades, 100);
    for (let i = 0; i < lns.length; i++) {
      const [n, scS, wS] = splitParts(lns[i], 3, "name | score % | weight %");
      const sc = parseNum(scS, `The score on line ${i + 1}`, 0, 1000);
      const w = parseNum(wS, `The weight on line ${i + 1}`, 0, 100);
      got += (sc * w) / 100;
      wsum += w;
      rows.push({ item: n, "score %": gFmt(sc), "weight %": gFmt(w), "points earned": fN((sc * w) / 100, 2) });
    }
    const fw = p.final_weight;
    if (Math.abs(wsum + fw - 100) > 0.01) {
      throw xErr("WEIGHTS_NOT_100", `The weights add up to ${gFmt(wsum + fw)}% (graded work ${gFmt(wsum)}% + final ${gFmt(fw)}%). They must total 100%.`);
    }
    const need = (p.target - got) / (fw / 100);
    const table = [
      ["A", 90],
      ["B", 80],
      ["C", 70],
      ["D", 60],
    ].map(([n, t]) => {
      const req = (Number(t) - got) / (fw / 100);
      return { grade: n, "course %": t, "needed on final": req <= 100 ? `${fN(Math.max(req, 0), 1)}%` : "not reachable" };
    });
    return {
      answer: need <= 100 ? `You need ${fN(Math.max(need, 0), 1)}% on the final` : "The target cannot be reached",
      currentPointsEarned: `${fN(got, 2)} of ${gFmt(wsum)}`,
      currentAverage: wsum ? `${fN((got / wsum) * 100, 1)}%` : "n/a",
      neededOnFinal: need > 0 ? `${fN(need, 2)}%` : "0% (you have already reached it)",
      reachable: need <= 100 ? "yes" : "no: even 100% is not enough",
      gradeIfFinalIsZero: `${fN(got, 2)}%`,
      gradeIfFinalIs100: `${fN(got + fw, 2)}%`,
      otherTargets: table,
      graded: rows,
    };
  },

  "reading-time-comprehension-planner": (p) => {
    const words = p.amount * (p.unit === "pages" ? p.words_per_page : 1);
    const speed = p.wpm * ({ skim: 1.5, normal: 1.0, study: 0.5 } as Record<string, number>)[p.purpose];
    const total = words / speed;
    const days = Math.ceil(total / p.daily_minutes - 1e-9);
    const start = parseDate(p.start, "The start date");
    const d: Record<string, unknown> = {
      answer: `${fN(total / 60, 1)} hours in total, about ${days} days at ${gFmt(p.daily_minutes)} min a day`,
      totalWords: Math.trunc(words),
      effectiveSpeedWpm: rInt(speed),
      totalMinutes: rPy(total, 1),
      totalHours: `${Math.floor(total / 60)}h ${rInt(total % 60)}min`,
      daysNeeded: days,
      finishDate: iso(addDays(start, days - 1)),
      [p.unit === "pages" ? "pagesPerDay" : "wordsPerDay"]: rPy(p.amount / days, 1),
    };
    if (String(p.deadline).trim()) {
      const avail = toOrdinal(parseDate(p.deadline, "The deadline")) - toOrdinal(start) + 1;
      if (avail < 1) throw xErr("INVALID_DATES", "The deadline must not be before the start date.");
      const need = total / avail;
      d.minutesPerDayForDeadline = rPy(need, 1);
      d.deadlineCheck = need <= p.daily_minutes ? "On track" : `Too slow: you need ${fN(need - p.daily_minutes, 0)} more minutes a day`;
    }
    d.sessionTip = p.daily_minutes > 45 ? "Sessions over 45 minutes work better with a short break." : "Short daily sessions are easy to keep up.";
    return d;
  },

  "ats-resume-cv-pdf-builder": async (p) => {
    if (!String(p.name).trim()) throw xErr("MISSING_NAME", "Please enter your name.");
    const contact = [p.email, p.phone, p.location, p.links].map((x) => String(x).trim()).filter(Boolean).join(" | ");
    const r = {
      name: String(p.name).trim(),
      headline: String(p.headline).trim(),
      contact,
      summary: String(p.summary).trim(),
      exp: parseBlocks(p.experience),
      edu: parseBlocks(p.education),
      skills: String(p.skills).split(/[,\n;]/).map((s) => s.trim()).filter(Boolean),
      certs: linesOf(p.certs, 30),
    };
    const meta = { jobs: r.exp.length, skills: r.skills.length, words: (JSON.stringify(r).match(/\w+/g) ?? []).length };
    const sections = ([
      ["PROFESSIONAL SUMMARY", "p", r.summary],
      ["EXPERIENCE", "b", r.exp],
      ["EDUCATION", "b", r.edu],
      ["SKILLS", "p", r.skills.join(", ")],
      ["CERTIFICATIONS", "l", r.certs],
    ] as [string, string, unknown][]).filter(([, , v]) => (Array.isArray(v) ? v.length > 0 : Boolean(v)));

    if (p.format === "docx") {
      return new FileOut(await buildResumeDocx({ name: r.name, headline: r.headline, contact: r.contact, sections }), "resume.docx", meta);
    }

    const pdf = await PDFDocument.create();
    pdf.setTitle(safeText(`${r.name} - Resume`));
    pdf.setAuthor(safeText(r.name));
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    const mx = 18 * MM;
    const my = 15 * MM;
    let page = pdf.addPage([W, H]);
    let y = H - my;
    const ensure = (h: number) => {
      if (y - h < my) {
        page = pdf.addPage([W, H]);
        y = H - my;
      }
    };
    page.drawText(safeText(r.name), { x: mx, y: y - 20, size: 20, font: bold, color: rgb(0.07, 0.07, 0.07) });
    y -= 24;
    if (r.headline) {
      page.drawText(safeText(r.headline), { x: mx, y: y - 11.5, size: 11.5, font, color: rgb(0.15, 0.15, 0.15) });
      y -= 15;
    }
    if (r.contact) {
      page.drawText(safeText(r.contact), { x: mx, y: y - 10, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
      y -= 14;
    }
    for (const [title, kind, val] of sections) {
      ensure(30);
      y -= 9;
      page.drawText(safeText(title), { x: mx, y: y - 11, size: 11, font: bold, color: rgb(0.07, 0.07, 0.07) });
      y -= 14;
      page.drawLine({ start: { x: mx, y }, end: { x: W - mx, y }, thickness: 0.8, color: rgb(0, 0, 0) });
      y -= 6;
      if (kind === "p") {
        for (const ln of wrapLines(String(val), font, 10, W - 2 * mx)) {
          ensure(14);
          page.drawText(ln, { x: mx, y: y - 10, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
          y -= 13.5;
        }
      } else if (kind === "l") {
        for (const x of val as string[]) {
          for (const ln of wrapLines(`- ${x}`, font, 10, W - 2 * mx)) {
            ensure(14);
            page.drawText(ln, { x: mx, y: y - 10, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
            y -= 13.5;
          }
        }
      } else {
        for (const b of val as { head: string[]; bullets: string[] }[]) {
          ensure(16);
          const lead = b.head.slice(0, 2).filter(Boolean).join(" - ");
          const rest = b.head.length > 2 ? `  ${b.head.slice(2).filter(Boolean).join(" | ")}` : "";
          page.drawText(safeText(lead), { x: mx, y: y - 10, size: 10, font: bold, color: rgb(0.07, 0.07, 0.07) });
          if (rest) {
            const lw = bold.widthOfTextAtSize(safeText(lead), 10);
            page.drawText(safeText(rest), { x: mx + lw, y: y - 10, size: 10, font, color: rgb(0.25, 0.25, 0.25) });
          }
          y -= 13.5;
          for (const bl of b.bullets) {
            for (const ln of wrapLines(`- ${bl}`, font, 10, W - 2 * mx - 10)) {
              ensure(14);
              page.drawText(ln, { x: mx + 10, y: y - 10, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
              y -= 13.5;
            }
          }
          y -= 4;
        }
      }
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "resume.pdf", meta);
  },

  "cover-letter-generator": async (p) => {
    const d = parseDate(p.date, "The date");
    const hl = linesOf(p.highlights, 8);
    if (!hl.length) throw xErr("EMPTY_INPUT", "Please add at least one highlight.");
    if (!String(p.role).trim() || !String(p.company).trim()) throw xErr("MISSING_FIELD", "The role and the company are both needed.");
    const mgr = String(p.manager).trim();
    const greet = mgr ? `Dear ${mgr},` : "Dear Hiring Manager,";
    const tone = p.tone;
    const opener = ({
      formal: `I am writing to apply for the position of ${p.role} at ${p.company}.`,
      friendly: `I was excited to see the ${p.role} opening at ${p.company}, and I would love to be considered.`,
      confident: `I am the ${p.role} that ${p.company} is looking for, and I am eager to show how I can contribute from day one.`,
    } as Record<string, string>)[tone];
    const why = String(p.why).trim() ? ` I am especially drawn to ${p.company} because of ${String(p.why).trim().replace(/\.+$/, "")}.` : "";
    const bullets = hl.map((h) => `- ${h.replace(/\.+$/, "")}.`).join("\n");
    const close = ({
      formal: "I would welcome the opportunity to discuss my application further. Thank you for your time and consideration.",
      friendly: "I would really enjoy talking about how I can help. Thank you for reading, and I hope to hear from you soon!",
      confident: "I would welcome a conversation about how I can help your team reach its goals. Thank you for your time.",
    } as Record<string, string>)[tone];
    const sign = ({ formal: "Yours sincerely,", friendly: "Warm regards,", confident: "Best regards," } as Record<string, string>)[tone];
    const body = `${fmtDateLong(d)}\n\n${greet}\n\n${opener}${why}\n\nHere is what I would bring to the role:\n${bullets}\n\n${close}\n\n${sign}\n${p.name}`;
    const letter = `${p.name}\n${p.contact}\n\n${body}\n`;
    const meta = { words: letter.trim().split(/\s+/).filter(Boolean).length, tone };
    if (p.format === "pdf") {
      const pdf = await buildPdfDoc({
        title: "",
        fromBlock: `${p.name}\n${p.contact}`,
        toBlock: "",
        meta: [],
        sections: [["", body]],
        accent: "#374151",
        footer: "",
        paper: p.paper,
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "cover-letter.pdf", meta);
    }
    return new TextOut(letter, "cover-letter.txt", "text/plain", meta);
  },

  "work-experience-tenure-calculator": (p) => {
    const asof = parseDate(p.as_of, "The as-of date");
    const rng: [Ymd, Ymd, string][] = [];
    const lns = linesOf(p.jobs, 200);
    for (let i = 0; i < lns.length; i++) {
      const parts = splitParts(lns[i], 2, "start | end");
      const s = parseDate(parts[0], `The start on line ${i + 1}`);
      const e = ["present", "now", "current", "today"].includes(parts[1].toLowerCase()) ? asof : parseDate(parts[1], `The end on line ${i + 1}`);
      if (toOrdinal(e) < toOrdinal(s)) throw xErr("INVALID_DATES", `Line ${i + 1}: the end date is before the start date.`);
      rng.push([s, e, parts.length > 2 ? parts[2] : ""]);
    }
    if (!rng.length) throw xErr("EMPTY_INPUT", "Please add at least one job.");
    rng.sort((a, b) => toOrdinal(a[0]) - toOrdinal(b[0]) || toOrdinal(a[1]) - toOrdinal(b[1]) || a[2].localeCompare(b[2]));
    const merged: [Ymd, Ymd][] = [];
    for (const [s, e] of rng) {
      if (merged.length && toOrdinal(s) <= toOrdinal(merged[merged.length - 1][1]) + 1) {
        if (toOrdinal(e) > toOrdinal(merged[merged.length - 1][1])) merged[merged.length - 1][1] = e;
      } else {
        merged.push([s, e]);
      }
    }
    const rows = rng.map(([s, e, lab]) => {
      const [y, m, d] = ymdDiff(s, addDays(e, 1));
      return { job: lab || "(no label)", from: iso(s), to: iso(e), length: `${y}y ${m}m ${d}d`, days: toOrdinal(e) - toOrdinal(s) + 1 };
    });
    let tm = 0;
    let td = 0;
    let tdays = 0;
    const mrows = merged.map(([s, e]) => {
      const [y, m, d] = ymdDiff(s, addDays(e, 1));
      tm += y * 12 + m;
      td += d;
      tdays += toOrdinal(e) - toOrdinal(s) + 1;
      return { from: iso(s), to: iso(e), length: `${y}y ${m}m ${d}d` };
    });
    tm += Math.floor(td / 30);
    td %= 30;
    const gaps = [];
    for (let i = 0; i < merged.length - 1; i++) {
      const g = toOrdinal(merged[i + 1][0]) - toOrdinal(merged[i][1]) - 1;
      if (g > p.gap_days) {
        gaps.push({ from: iso(addDays(merged[i][1], 1)), to: iso(addDays(merged[i + 1][0], -1)), days: g });
      }
    }
    const d: Record<string, unknown> = {
      answer: `${Math.floor(tm / 12)} years, ${tm % 12} months, ${td} days of experience`,
      totalYears: Math.floor(tm / 12),
      totalMonths: tm % 12,
      totalDays: td,
      totalCalendarDays: tdays,
      decimalYears: rPy(tdays / 365.25, 2),
      overlapDaysNotCounted: rows.reduce((a, r) => a + r.days, 0) - tdays,
      jobs: rows,
      countedPeriods: mrows,
    };
    if (gaps.length) d.gaps = gaps;
    return d;
  },

  "job-application-tracker-csv-builder": (p) => {
    const { heads, rows } = parseTable(p.rows, true, 3, "applications");
    const ci = findCol(heads, ["company", "employer"]);
    const ri = findCol(heads, ["role", "position", "title"]);
    const ai = findCol(heads, ["applied", "date", "applied_date"]);
    const si = findCol(heads, ["stage", "status"]);
    const fi = findCol(heads, ["follow_up", "followup", "next"], false);
    const asof = parseDate(p.as_of, "Today's date");
    const order = ["applied", "screen", "interview", "offer", "accepted", "rejected", "withdrawn", "ghosted"];
    const alias: Record<string, string> = { screening: "screen", "phone screen": "screen", interviewing: "interview", interviews: "interview", "no response": "ghosted" };
    const cnt: Record<string, number> = {};
    const due: Record<string, unknown>[] = [];
    const active: number[] = [];
    let apps = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const n = i + 2;
      let st = String(r[si] ?? "").trim().toLowerCase();
      st = alias[st] ?? st;
      if (!order.includes(st)) throw xErr("UNKNOWN_STAGE", `Row ${n}: the stage '${st.slice(0, 20)}' is not known. Use: ${order.join(", ")}.`);
      const a = parseDate(String(r[ai] ?? ""), `The applied date on row ${n}`);
      cnt[st] = (cnt[st] ?? 0) + 1;
      apps++;
      if (["applied", "screen", "interview"].includes(st)) active.push(toOrdinal(asof) - toOrdinal(a));
      if (fi >= 0 && String(r[fi] ?? "").trim()) {
        const f = parseDate(String(r[fi]), `The follow-up date on row ${n}`);
        if (toOrdinal(f) <= toOrdinal(asof) && ["applied", "screen", "interview", "offer"].includes(st)) {
          due.push({ company: String(r[ci]).trim(), role: String(r[ri]).trim(), stage: st, "follow up": iso(f), "days overdue": toOrdinal(asof) - toOrdinal(f) });
        }
      }
    }
    const responded = apps - (cnt.applied ?? 0) - (cnt.ghosted ?? 0);
    const reached = (cnt.interview ?? 0) + (cnt.offer ?? 0) + (cnt.accepted ?? 0);
    const d: Record<string, unknown> = {
      answer: `${apps} applications, ${fN((responded / apps) * 100, 0)}% response rate, ${reached} reached interview or better`,
      applications: apps,
      responseRate: `${fN((responded / apps) * 100, 1)}%`,
      interviewRate: `${fN((reached / apps) * 100, 1)}%`,
      offerRate: `${fN((((cnt.offer ?? 0) + (cnt.accepted ?? 0)) / apps) * 100, 1)}%`,
      stillActive: active.length,
      avgDaysActiveSinceApplied: active.length ? rPy(active.reduce((a, b) => a + b, 0) / active.length, 1) : 0,
      byStage: order.filter((s) => s in cnt).map((s) => ({ stage: s, count: cnt[s], "share %": fN((cnt[s] / apps) * 100, 1) })),
    };
    if (due.length) d.followUpsDue = due.sort((a, b) => Number(b["days overdue"]) - Number(a["days overdue"]));
    return d;
  },

  "star-interview-answer-builder": (p) => {
    const keys = ["situation", "task", "action", "result"] as const;
    const parts: Record<string, string> = {};
    for (const k of keys) {
      const v = String(p[k]).trim();
      if (!v) throw xErr("MISSING_PART", `Please fill in the ${k[0].toUpperCase()}${k.slice(1)} box.`);
      parts[k] = v;
    }
    const tidy = (s: string) => (".!?".includes(s[s.length - 1]) ? s : `${s}.`);
    const story = keys.map((k) => tidy(parts[k])).join(" ");
    const wc: Record<string, number> = {};
    let total = 0;
    for (const k of keys) {
      const c = parts[k].split(/\s+/).filter(Boolean).length;
      wc[k] = c;
      total += c;
    }
    const secs = (total / p.wpm) * 60;
    const tips: string[] = [];
    if (wc.action / total < 0.4) tips.push("Spend more time on your Action: interviewers want to hear what you did, ideally 40 to 60% of the story.");
    if (!/\d/.test(parts.result)) tips.push("Add a number to your Result (a percentage, a time or an amount) to make it concrete.");
    if (/\bwe\b/i.test(parts.action) && !/\bI\b/.test(parts.action)) tips.push("Use 'I' in your Action so it is clear what you personally did, not just the team.");
    if (secs > 150) tips.push("The story takes more than 2.5 minutes to say. Trim the Situation and Task.");
    if (secs < 45) tips.push("The story is under 45 seconds. Add detail to the Action and Result.");
    const d: Record<string, unknown> = {
      answer: `${total} words, about ${Math.floor(secs / 60)}:${String(Math.trunc(secs % 60)).padStart(2, "0")} to say`,
      totalWords: total,
      speakingTimeSeconds: rInt(secs),
      balance: keys.map((k) => `${k[0].toUpperCase()}${k.slice(1)} ${fN((wc[k] / total) * 100, 0)}%`).join(", "),
      lengthCheck: secs >= 45 && secs <= 150 ? "good (45 seconds to 2.5 minutes)" : "outside the usual 1 to 2 minute range",
      story: (String(p.question).trim() ? `Question: ${String(p.question).trim()}\n\n` : "") + story,
    };
    if (tips.length) d.tips = tips.map((t) => ({ tip: t }));
    return d;
  },

  "printable-survey-questionnaire-pdf": async (p) => {
    const qs: [string, string, string[]][] = [];
    const lns = linesOf(p.questions, 200);
    for (let i = 0; i < lns.length; i++) {
      const ln = lns[i];
      if (ln.startsWith("#")) {
        qs.push(["h", ln.replace(/^[# ]+/, "").trim(), []]);
        continue;
      }
      const m = /^\[(mcq|likert|yesno|open)\]\s*(.*)$/i.exec(ln);
      if (!m) throw xErr("INVALID_QUESTION", `Line ${i + 1} ('${ln.slice(0, 40)}') must start with [mcq], [likert], [yesno] or [open], or with # for a section.`);
      const t = m[1].toLowerCase();
      const bar = m[2].indexOf("|");
      const q = (bar >= 0 ? m[2].slice(0, bar) : m[2]).trim();
      const opts = (bar >= 0 ? m[2].slice(bar + 1) : "").split(";").map((x) => x.trim()).filter(Boolean);
      if (t === "mcq" && opts.length < 2) throw xErr("INVALID_QUESTION", `Line ${i + 1}: a multiple-choice question needs options after a | separated by ;`);
      qs.push([t, q, opts]);
    }
    const nq = qs.filter(([t]) => t !== "h").length;
    if (!nq) throw xErr("EMPTY_INPUT", "Please add at least one question.");
    const acc = parseHexColor(p.accent);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    const m = 20 * MM;
    const labels = ({
      "5": ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"],
      "7": ["1", "2", "3", "4", "5", "6", "7"],
      "4": ["Strongly disagree", "Disagree", "Agree", "Strongly agree"],
    } as Record<string, string[]>)[p.scale];
    let page = pdf.addPage([W, H]);
    let y = H - m;
    const need = (h: number) => {
      if (y - h < m) {
        page = pdf.addPage([W, H]);
        y = H - m;
      }
    };
    page.drawText(safeText(String(p.title).slice(0, 70)), { x: m, y: y - 14, size: 18, font: bold, color: acc });
    y -= 30;
    if (String(p.intro).trim()) {
      for (const ln of wrapLines(p.intro, font, 10, W - 2 * m)) {
        page.drawText(ln, { x: m, y, size: 10, font, color: rgb(0.25, 0.25, 0.25) });
        y -= 13;
      }
      y -= 6;
    }
    let qn = 0;
    for (const [t, q, o] of qs) {
      if (t === "h") {
        need(40);
        y -= 6;
        page.drawText(safeText(q), { x: m, y: y - 12, size: 12, font: bold, color: acc });
        page.drawLine({ start: { x: m, y: y - 16 }, end: { x: W - m, y: y - 16 }, thickness: 1, color: acc });
        y -= 28;
        continue;
      }
      qn++;
      const wrapped = wrapLines(`${qn}. ${q}`, bold, 10.5, W - 2 * m);
      const bodyH = t === "mcq" ? o.length * 15 + 4 : t === "likert" ? 34 : t === "yesno" ? 20 : p.lines * 20 + 4;
      need(wrapped.length * 14 + bodyH + 10);
      for (const ln of wrapped) {
        page.drawText(ln, { x: m, y: y - 11, size: 10.5, font: bold, color: rgb(0.07, 0.07, 0.07) });
        y -= 14;
      }
      if (t === "mcq") {
        for (const x of o) {
          page.drawRectangle({ x: m + 8, y: y - 11, width: 9, height: 9, borderWidth: 0.8, borderColor: rgb(0.2, 0.2, 0.2) });
          page.drawText(safeText(x.slice(0, 90)), { x: m + 24, y: y - 10, size: 10, font, color: rgb(0.07, 0.07, 0.07) });
          y -= 15;
        }
      } else if (t === "yesno") {
        ["Yes", "No"].forEach((x, k) => {
          page.drawRectangle({ x: m + 8 + k * 60, y: y - 13, width: 9, height: 9, borderWidth: 0.8, borderColor: rgb(0.2, 0.2, 0.2) });
          page.drawText(x, { x: m + 24 + k * 60, y: y - 12, size: 10, font, color: rgb(0.07, 0.07, 0.07) });
        });
        y -= 20;
      } else if (t === "likert") {
        const cw = (W - 2 * m - 16) / labels.length;
        labels.forEach((lab, k) => {
          const cx = m + 8 + cw * (k + 0.5);
          page.drawCircle({ x: cx, y: y - 8, size: 5, borderWidth: 0.8, borderColor: rgb(0.2, 0.2, 0.2) });
          wrapLines(lab, font, 7, cw - 2).slice(0, 2).forEach((part, j) => {
            const pw = font.widthOfTextAtSize(part, 7);
            page.drawText(part, { x: cx - pw / 2, y: y - 23 - j * 8, size: 7, font, color: rgb(0.07, 0.07, 0.07) });
          });
        });
        y -= 34;
      } else {
        for (let k = 0; k < p.lines; k++) {
          page.drawLine({ start: { x: m + 8, y: y - 16 - k * 20 }, end: { x: W - m, y: y - 16 - k * 20 }, thickness: 0.8, color: rgb(0.2, 0.2, 0.2) });
        }
        y -= p.lines * 20 + 4;
      }
      y -= 10;
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "survey.pdf", {
      questions: nq,
      sections: qs.filter(([t]) => t === "h").length,
    });
  },

  "html-feedback-form-generator": (p) => {
    const FIELD_TYPES = ["text", "email", "tel", "url", "number", "date", "textarea", "select", "radio", "checkbox", "rating"];
    const act = String(p.action).trim();
    if (act && !/^(https:\/\/|\/|#)/.test(act)) {
      throw xErr("INVALID_ACTION", "The form action must start with https:// or / (or be empty). Other kinds of links are refused.");
    }
    const acc = String(p.accent).trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(acc)) throw xErr("INVALID_COLOR", "The accent colour must look like #2563EB.");
    const out: string[] = [];
    const used = new Set<string>();
    const lns = linesOf(p.fields, 40);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 2 || !FIELD_TYPES.includes(parts[0].toLowerCase())) {
        throw xErr("INVALID_FIELD", `Line ${i + 1} ('${lns[i].slice(0, 40)}') must start with one of: ${FIELD_TYPES.join(", ")}, then | label.`);
      }
      const t = parts[0].toLowerCase();
      const label = parts[1];
      const req = parts.length > 2 && ["yes", "y", "true", "required", "1"].includes(parts[2].toLowerCase());
      const opts = (parts[3] ?? "").split(";").map((x) => x.trim()).filter(Boolean);
      const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `field-${i + 1}`;
      let fid = base;
      let k = 2;
      while (used.has(fid)) {
        fid = `${base}-${k}`;
        k++;
      }
      used.add(fid);
      const ra = req ? ' required aria-required="true"' : "";
      const star = req ? ' <span class="req" aria-hidden="true">*</span>' : "";
      if (["select", "radio", "checkbox"].includes(t) && !opts.length) {
        throw xErr("MISSING_OPTIONS", `Line ${i + 1}: '${t}' needs options after the last |, separated by ;`);
      }
      if (t === "radio" || t === "checkbox") {
        const items = opts
          .map((o) => `<label class="opt"><input type="${t}" name="${fid}${t === "checkbox" ? "[]" : ""}" value="${htmlEsc(o)}"${req && t === "radio" ? ra : ""}> ${htmlEsc(o)}</label>`)
          .join("");
        out.push(`  <fieldset class="field">\n    <legend>${htmlEsc(label)}${star}</legend>\n    ${items}\n  </fieldset>`);
      } else if (t === "rating") {
        const items = [1, 2, 3, 4, 5]
          .map((n) => `<label class="opt"><input type="radio" name="${fid}" value="${n}"${req && n === 1 ? ra : ""}> ${n}</label>`)
          .join("");
        out.push(`  <fieldset class="field">\n    <legend>${htmlEsc(label)} (1 = poor, 5 = excellent)${star}</legend>\n    ${items}\n  </fieldset>`);
      } else {
        const ac = t === "email" ? ' autocomplete="email"' : t === "tel" ? ' autocomplete="tel"' : label.toLowerCase().includes("name") ? ' autocomplete="name"' : "";
        let ctl: string;
        if (t === "textarea") ctl = `<textarea id="${fid}" name="${fid}" rows="5"${ra}></textarea>`;
        else if (t === "select") ctl = `<select id="${fid}" name="${fid}"${ra}><option value="">Choose...</option>${opts.map((o) => `<option>${htmlEsc(o)}</option>`).join("")}</select>`;
        else ctl = `<input id="${fid}" name="${fid}" type="${t}"${ac}${ra}>`;
        out.push(`  <div class="field">\n    <label for="${fid}">${htmlEsc(label)}${star}</label>\n    ${ctl}\n  </div>`);
      }
    }
    if (!out.length) throw xErr("EMPTY_INPUT", "Please add at least one field.");
    const form =
      `<form class="fb-form" aria-labelledby="fb-title"${act ? ` action="${htmlEsc(act)}"` : ""} method="${p.method}">\n` +
      `  <h2 id="fb-title">${htmlEsc(p.title)}</h2>\n${out.join("\n")}\n  <button type="submit">${htmlEsc(p.submit)}</button>\n</form>`;
    let css = "";
    if (p.theme !== "plain") {
      const [bg, fg, bd, inp] = p.theme === "light" ? ["#ffffff", "#111827", "#d1d5db", "#ffffff"] : ["#111827", "#f3f4f6", "#4b5563", "#1f2937"];
      css = `.fb-form { max-width: 36rem; margin: 0 auto; padding: 1.5rem; background: ${bg}; color: ${fg}; border: 1px solid ${bd}; border-radius: .75rem; font: 1rem/1.5 system-ui, sans-serif; }
.fb-form h2 { margin: 0 0 1rem; font-size: 1.4rem; }
.fb-form .field { display: block; margin: 0 0 1rem; padding: 0; border: 0; }
.fb-form label, .fb-form legend { display: block; margin-bottom: .35rem; font-weight: 600; }
.fb-form .opt { display: inline-flex; align-items: center; gap: .35rem; margin: 0 1rem .35rem 0; font-weight: 400; }
.fb-form input:not([type=radio]):not([type=checkbox]), .fb-form select, .fb-form textarea { width: 100%; box-sizing: border-box; padding: .6rem .7rem; font: inherit; color: ${fg}; background: ${inp}; border: 1px solid ${bd}; border-radius: .5rem; }
.fb-form :focus-visible { outline: 3px solid ${acc}; outline-offset: 2px; }
.fb-form .req { color: #dc2626; }
.fb-form button { padding: .7rem 1.4rem; font: inherit; font-weight: 600; color: #fff; background: ${acc}; border: 0; border-radius: .5rem; cursor: pointer; }
.fb-form button:hover { filter: brightness(.92); }
@media (max-width: 480px) { .fb-form { padding: 1rem; border-radius: 0; } }`;
    }
    const html = `${css ? `<style>\n${css}\n</style>\n` : ""}${form}\n`;
    return new TextOut(html, "feedback-form.html", "text/html", { fields: out.length, styled: Boolean(css), scripts: 0 });
  },

  "certificate-of-completion-pdf-maker": async (p) => {
    if (!String(p.recipient).trim() || !String(p.course).trim()) throw xErr("MISSING_FIELD", "The recipient and the course are both needed.");
    const d = parseDate(p.date, "The date");
    const [W, H] = p.paper === "LETTER" ? [792, 612] : [841.89, 595.28];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const page = pdf.addPage([W, H]);
    const acc = parseHexColor(p.accent);
    if (p.style === "classic") {
      page.drawRectangle({ x: 12 * MM, y: 12 * MM, width: W - 24 * MM, height: H - 24 * MM, borderWidth: 4, borderColor: acc });
      page.drawRectangle({ x: 17 * MM, y: 17 * MM, width: W - 34 * MM, height: H - 34 * MM, borderWidth: 1, borderColor: acc });
    } else if (p.style === "modern") {
      page.drawRectangle({ x: 0, y: H - 22 * MM, width: W, height: 22 * MM, color: acc });
      page.drawRectangle({ x: 0, y: 0, width: W, height: 10 * MM, color: acc });
    } else {
      page.drawRectangle({ x: 15 * MM, y: 15 * MM, width: W - 30 * MM, height: H - 30 * MM, borderWidth: 1, borderColor: acc });
    }
    const cx = W / 2;
    const center = (txt: string, yPos: number, fnt: typeof font, sz: number, col = rgb(0.07, 0.07, 0.07)) => {
      const s = safeText(txt);
      page.drawText(s, { x: cx - fnt.widthOfTextAtSize(s, sz) / 2, y: yPos, size: sz, font: fnt, color: col });
    };
    center("CERTIFICATE", H - 52 * MM, bold, 34, acc);
    center("OF COMPLETION", H - 62 * MM, font, 14, rgb(0.25, 0.25, 0.25));
    center("This certificate is proudly presented to", H - 82 * MM, font, 12, rgb(0.25, 0.25, 0.25));
    const name = String(p.recipient).trim();
    let size = 32;
    while (size > 14 && bold.widthOfTextAtSize(safeText(name), size) > W - 60 * MM) size--;
    center(name, H - 100 * MM, bold, size);
    page.drawLine({ start: { x: cx - 70 * MM, y: H - 104 * MM }, end: { x: cx + 70 * MM, y: H - 104 * MM }, thickness: 1, color: rgb(0.6, 0.6, 0.6) });
    center("for successfully completing", H - 118 * MM, font, 12, rgb(0.25, 0.25, 0.25));
    let csz = 20;
    const course = String(p.course).trim();
    while (csz > 11 && bold.widthOfTextAtSize(safeText(course), csz) > W - 60 * MM) csz--;
    center(course, H - 130 * MM, bold, csz, acc);
    if (String(p.detail).trim()) center(String(p.detail).trim(), H - 140 * MM, font, 11, rgb(0.25, 0.25, 0.25));
    const base = 38 * MM;
    page.drawLine({ start: { x: 35 * MM, y: base }, end: { x: 95 * MM, y: base }, thickness: 1, color: rgb(0.2, 0.2, 0.2) });
    page.drawLine({ start: { x: W - 95 * MM, y: base }, end: { x: W - 35 * MM, y: base }, thickness: 1, color: rgb(0.2, 0.2, 0.2) });
    const drawC = (txt: string, xPos: number, yPos: number, fnt = font, sz = 10, col = rgb(0.25, 0.25, 0.25)) => {
      const s = safeText(txt);
      page.drawText(s, { x: xPos - fnt.widthOfTextAtSize(s, sz) / 2, y: yPos, size: sz, font: fnt, color: col });
    };
    drawC(fmtDateLong(d), 65 * MM, base - 12);
    drawC("Date", 65 * MM, base - 24);
    const sig = String(p.signer).trim()
      ? `${String(p.signer).trim()}${String(p.signer_title).trim() ? `, ${String(p.signer_title).trim()}` : ""}`
      : String(p.issuer).trim();
    drawC(sig, W - 65 * MM, base - 12);
    drawC("Signature", W - 65 * MM, base - 24);
    center(String(p.issuer).trim(), base - 4, bold, 12, rgb(0.25, 0.25, 0.25));
    if (String(p.cert_id).trim()) center(`Certificate ID: ${String(p.cert_id).trim()}`, 22 * MM, font, 8, rgb(0.5, 0.5, 0.5));
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "certificate.pdf", { recipient: name, date: iso(d) });
  },

  "rubric-grading-sheet-generator": async (p) => {
    const levels: [string, number][] = [];
    for (const x of String(p.levels).split(/[,\n;]/).map((s) => s.trim()).filter(Boolean)) {
      const m = /^(.*?)\s*\(\s*(-?\d+(?:\.\d+)?)\s*\)\s*$/.exec(x);
      if (!m) throw xErr("INVALID_LEVEL", `The level '${x.slice(0, 30)}' must look like Excellent (4).`);
      levels.push([m[1].trim(), Number(m[2])]);
    }
    if (levels.length < 2) throw xErr("INVALID_LEVEL", "Please give at least two levels, like: Excellent (4), Good (3), Fair (2), Poor (1)");
    levels.sort((a, b) => b[1] - a[1]);
    const crits: [string, number, string[]][] = [];
    const lns = linesOf(p.criteria, 40);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 2) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: criterion | weight | descriptions separated by ;`);
      const desc = (parts[2] ?? "").split(";").map((x) => x.trim());
      while (desc.length < levels.length) desc.push("");
      crits.push([parts[0], parseNum(parts[1], `The weight on line ${i + 1}`, 0, 1000), desc.slice(0, levels.length)]);
    }
    if (!crits.length) throw xErr("EMPTY_INPUT", "Please add at least one criterion.");
    const top = levels[0][1];
    const maxpts = crits.reduce((a, [, w]) => a + w * top, 0);
    const meta = { criteria: crits.length, levels: levels.length, maxPoints: maxpts, totalWeight: crits.reduce((a, [, w]) => a + w, 0) };
    const head = ["Criterion", "Weight", ...levels.map(([n, s]) => `${n} (${gFmt(s)})`), "Score"];
    const rows = crits.map(([n, w, ds]) => [n, gFmt(w), ...levels.map(([, s], idx) => `${ds[idx] || "-"}\n= ${gFmt(w * s)} pts`), `/ ${gFmt(w * top)}`]);
    if (p.format === "md") {
      const md =
        `# ${p.title}\n\n| ${head.join(" | ")} |\n|${"---|".repeat(head.length)}\n` +
        `${rows.map((r) => `| ${r.map((c) => c.replace(/\n/g, " ").replace(/\|/g, "/")).join(" | ")} |`).join("\n")}\n\n**Total: ______ / ${gFmt(maxpts)}**\n`;
      return new TextOut(md, "rubric.md", "text/markdown", meta);
    }
    if (p.format === "html") {
      const h =
        `<h2>${htmlEsc(p.title)}</h2>\n<table>\n<thead><tr>${head.map((x) => `<th scope="col">${htmlEsc(x)}</th>`).join("")}</tr></thead>\n<tbody>\n` +
        `${rows.map((r) => `<tr><th scope="row">${htmlEsc(r[0])}</th>${r.slice(1).map((c) => `<td>${htmlEsc(c).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`).join("\n")}\n` +
        `</tbody>\n<tfoot><tr><th scope="row" colspan="${head.length - 1}">Total</th><td>______ / ${gFmt(maxpts)}</td></tr></tfoot>\n</table>\n`;
      return new TextOut(h, "rubric.html", "text/html", meta);
    }
    const [W, H] = p.paper === "LETTER" ? [792, 612] : [841.89, 595.28];
    const pdf = await PDFDocument.create();
    pdf.setTitle(safeText(p.title));
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const m = 12 * MM;
    const avail = W - 24 * MM;
    const widths = [avail * 0.16, avail * 0.06, ...Array(levels.length).fill((avail * 0.62) / levels.length), avail * 0.16];
    let page = pdf.addPage([W, H]);
    let y = H - m;
    page.drawText(safeText(p.title), { x: m, y: y - 16, size: 16, font: bold });
    y -= 26;
    const drawRow = (cells: string[], headerRow: boolean, idx: number) => {
      const wrapped = cells.map((c, j) => wrapLines(c, headerRow ? bold : font, headerRow ? 8.5 : 8, widths[j] - 8));
      const rh = Math.max(...wrapped.map((w) => w.length)) * 10 + 8;
      if (y - rh < m) {
        page = pdf.addPage([W, H]);
        y = H - m;
      }
      if (headerRow) page.drawRectangle({ x: m, y: y - rh, width: avail, height: rh, color: rgb(0.216, 0.255, 0.318) });
      else if (idx % 2 === 1) page.drawRectangle({ x: m, y: y - rh, width: avail, height: rh, color: rgb(0.953, 0.957, 0.965) });
      let x = m;
      for (let j = 0; j < cells.length; j++) {
        page.drawRectangle({ x, y: y - rh, width: widths[j], height: rh, borderWidth: 0.5, borderColor: rgb(0.61, 0.64, 0.69) });
        wrapped[j].forEach((ln, k) => {
          page.drawText(ln, {
            x: x + 4,
            y: y - 11 - k * 10,
            size: headerRow ? 8.5 : 8,
            font: headerRow ? bold : font,
            color: headerRow ? rgb(1, 1, 1) : rgb(0.07, 0.07, 0.07),
          });
        });
        x += widths[j];
      }
      y -= rh;
    };
    drawRow(head, true, 0);
    rows.forEach((r, i) => drawRow(r, false, i));
    y -= 16;
    page.drawText(safeText(`Student: ______________________   Total: ______ / ${gFmt(maxpts)}`), { x: m, y, size: 10, font: bold });
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "rubric.pdf", meta);
  },

  "lesson-plan-template-pdf-generator": async (p) => {
    const obj = linesOf(p.objectives, 30);
    if (!obj.length) throw xErr("EMPTY_INPUT", "Please add at least one objective.");
    const acts: string[][] = [];
    let tot = 0;
    const lns = linesOf(p.activities, 40);
    for (let i = 0; i < lns.length; i++) {
      const parts = splitParts(lns[i], 2, "activity name | minutes");
      const m = parseNum(parts[1], `The minutes on line ${i + 1}`, 1, 480);
      tot += m;
      acts.push(parts);
    }
    if (!acts.length) throw xErr("EMPTY_INPUT", "Please add at least one activity.");
    const d = String(p.date).trim() ? parseDate(p.date, "The date") : null;
    const ok = Math.abs(tot - p.duration) < 0.5;
    let t = 0;
    const rows = acts.map(([n, mStr]) => {
      const mv = Number(mStr);
      const r = [n, `${gFmt(t)}-${gFmt(t + mv)} min`, `${gFmt(mv)} min`, ""];
      t += mv;
      return r;
    });
    const pdf = await buildPdfDoc({
      title: "Lesson plan",
      fromBlock: `${p.teacher}\n${p.grade}`.trim(),
      toBlock: p.subject,
      toLabel: "Subject",
      meta: [
        ["Date", d ? iso(d) : ""],
        ["Length", `${gFmt(p.duration)} min`],
      ],
      columns: ["Activity", "Time", "Minutes", "Notes"],
      rows,
      colWidths: [0.5, 0.2, 0.14, 0.16],
      totalsRows: [["Planned", `${gFmt(tot)} of ${gFmt(p.duration)} min`]],
      sections: [
        ["Objectives", obj.map((o) => `- ${o}`).join("\n")],
        ["Materials", linesOf(p.materials, 40).map((m) => `- ${m}`).join("\n")],
        ["Assessment", p.assessment],
        ["Homework", p.homework],
      ],
      accent: p.accent,
      footer: p.subject,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "lesson-plan.pdf", {
      objectives: obj.length,
      activities: acts.length,
      plannedMinutes: tot,
      lessonMinutes: p.duration,
      timeMatches: ok ? "yes" : `no (${tot < p.duration ? "short" : "over"} by ${gFmt(Math.abs(tot - p.duration))} min)`,
    });
  },

  "attendance-sheet-printable-pdf": async (p) => {
    const names = linesOf(p.students, 100);
    if (!names.length) throw xErr("EMPTY_INPUT", "Please add at least one student.");
    let heads: string[];
    const mon = String(p.month).trim();
    if (mon) {
      const mm = /^(\d+)-(\d+)$/.exec(mon);
      if (!mm) throw xErr("INVALID_MONTH", "Write the month as YYYY-MM, for example 2027-02.");
      const y = Number(mm[1]);
      const m = Number(mm[2]);
      if (y < 1 || y > 9999 || m < 1 || m > 12) throw xErr("INVALID_MONTH", "Write the month as YYYY-MM, for example 2027-02.");
      let days = Array.from({ length: daysInMonth(y, m) }, (_, i) => ({ y, m, d: i + 1 }));
      if (p.weekdays_only) days = days.filter((d) => weekday(d) < 5);
      heads = days.map((d) => String(d.d));
    } else {
      heads = Array.from({ length: p.columns }, (_, i) => String(i + 1));
    }
    const [W, H] = p.paper === "LETTER" ? [792, 612] : [841.89, 595.28];
    const data: string[][] = [
      ["#", "Student", ...heads],
      ...names.map((n, i) => [String(i + 1), n, ...Array(heads.length).fill("")]),
      ...Array.from({ length: p.blank_rows }, (_, i) => [String(names.length + i + 1), "", ...Array(heads.length).fill("")]),
    ];
    const colW = (W - 28 * MM - 56 * MM) / heads.length;
    const cw = [8 * MM, 48 * MM, ...Array(heads.length).fill(colW)];
    const pdf = await PDFDocument.create();
    pdf.setTitle("Attendance");
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([W, H]);
    let y = H - 14 * MM;
    const hdr = `Attendance: ${p.class_name}${mon ? `  (${mon})` : ""}   Mark: P present, A absent, L late`;
    page.drawText(safeText(hdr), { x: 14 * MM, y: y - 11, size: 11, font: bold });
    y -= 20;
    const rh = 18;
    for (let r = 0; r < data.length; r++) {
      if (y - rh < 12 * MM) {
        page = pdf.addPage([W, H]);
        y = H - 14 * MM;
      }
      if (r === 0) page.drawRectangle({ x: 14 * MM, y: y - rh, width: W - 28 * MM, height: rh, color: rgb(0.898, 0.906, 0.922) });
      else if (r % 2 === 0) page.drawRectangle({ x: 14 * MM, y: y - rh, width: W - 28 * MM, height: rh, color: rgb(0.976, 0.98, 0.984) });
      let x = 14 * MM;
      for (let c = 0; c < data[r].length; c++) {
        page.drawRectangle({ x, y: y - rh, width: cw[c], height: rh, borderWidth: 0.4, borderColor: rgb(0.5, 0.5, 0.5) });
        const txt = safeText(data[r][c]);
        if (txt) {
          const fnt = r === 0 ? bold : font;
          const tx = c >= 2 ? x + cw[c] / 2 - fnt.widthOfTextAtSize(txt, 8) / 2 : x + 4;
          page.drawText(txt, { x: tx, y: y - 12, size: 8, font: fnt });
        }
        x += cw[c];
      }
      y -= rh;
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "attendance-sheet.pdf", {
      students: names.length,
      dayColumns: heads.length,
      rows: data.length - 1,
    });
  },

  "word-bank-matching-worksheet-pdf": async (p) => {
    const pairs = linesOf(p.pairs, 31).map((ln) => splitParts(ln, 2, "word | meaning"));
    if (pairs.length < 3 || pairs.length > 30) throw xErr("PAIR_COUNT", "Give between 3 and 30 pairs.");
    if (new Set(pairs.map(([a]) => a.toLowerCase())).size !== pairs.length) throw xErr("DUPLICATE_WORD", "Each word can appear only once.");
    const rng = new Rng(new PyRandom(p.seed), false);
    const order = Array.from({ length: pairs.length }, (_, i) => i);
    rng.shuffle(order);
    let bank = Array.from({ length: pairs.length }, (_, i) => i);
    rng.shuffle(bank);
    if (pairs.length > 1 && bank.every((v, i) => v === i)) bank = [...bank.slice(1), bank[0]];
    const letter: Record<number, string> = {};
    bank.forEach((w, i) => {
      letter[w] = i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`;
    });
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const [W, H] = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    const m = 18 * MM;
    let page = pdf.addPage([W, H]);
    const drawHead = (sub: string) => {
      page.drawText(safeText(String(p.title).slice(0, 60) + sub), { x: m, y: H - m, size: 16, font: bold });
      const nm = "Name: ______________________";
      page.drawText(nm, { x: W - m - font.widthOfTextAtSize(nm, 9), y: H - m, size: 9, font });
    };
    drawHead("");
    page.drawText("Write the letter of the matching word next to each meaning.", { x: m, y: H - m - 22, size: 10, font: bold });
    page.drawText("Word bank", { x: m, y: H - m - 46, size: 11, font: bold });
    let y = H - m - 62;
    const half = Math.ceil(pairs.length / 2);
    bank.forEach((w, k) => {
      page.drawText(safeText(`${letter[w]}.  ${pairs[w][0]}`), { x: m + (k < half ? 0 : 85 * MM), y: y - (k % half) * 14, size: 10.5, font });
    });
    y -= half * 14 + 20;
    page.drawText("Meanings", { x: m, y, size: 11, font: bold });
    y -= 18;
    order.forEach((i, idx) => {
      const n = idx + 1;
      const lines = wrapLines(pairs[i][1], font, 10.5, W - 2 * m - 40);
      if (y - 14 * lines.length < m) {
        page = pdf.addPage([W, H]);
        y = H - m;
      }
      page.drawText("____", { x: m, y, size: 10.5, font });
      page.drawText(safeText(`${n}.  ${lines[0] ?? ""}`), { x: m + 34, y, size: 10.5, font });
      for (const ln of lines.slice(1)) {
        y -= 13;
        page.drawText(ln, { x: m + 52, y, size: 10.5, font });
      }
      y -= 20;
    });
    if (p.answer_key) {
      page = pdf.addPage([W, H]);
      drawHead(" - Answer key");
      y = H - m - 30;
      order.forEach((i, idx) => {
        page.drawText(safeText(`${idx + 1}. ${letter[i]}  (${pairs[i][0]})`), { x: m, y, size: 11, font });
        y -= 16;
      });
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "matching-worksheet.pdf", {
      pairs: pairs.length,
      answerKey: p.answer_key ? "yes" : "no",
      key: order.map((i, idx) => `${idx + 1}=${letter[i]}`).join(", "),
    });
  },

  "salary-negotiation-counter-offer-calculator": (p) => {
    const { offer: o, market_low: lo, market_high: hi, target: tg } = p;
    if (lo > hi) throw xErr("INVALID_RANGE", "The market low cannot be above the market high.");
    const mo = parseNum(p.months, "Pay months", 1, 24);
    let anchor = Math.min(hi * 1.05, tg * (1 + p.anchor_pct / 100));
    anchor = Math.ceil(anchor / 100) * 100;
    const walk = Math.max(o, lo);
    const cur = String(p.currency).trim();
    const pos = hi > lo ? ((o - lo) / (hi - lo)) * 100 : 50.0;
    const verdict =
      o < lo
        ? "below the market range"
        : pos < 50
          ? "within the range, lower half"
          : o <= hi
            ? "within the range, upper half"
            : "above the market range";
    const f = (v: number) => `${cur}${commaNum(rInt(v))}`;
    return {
      answer: `Counter at ${f(anchor)}; accept ${f(Math.max(tg, walk))} or more; walk away below ${f(walk)}`,
      offerVsMarket: verdict,
      offerPositionInRange: `${fN(Math.max(0.0, Math.min(100.0, pos)), 0)}%`,
      anchor,
      target: tg,
      walkAway: walk,
      increaseAskedOverOffer: `${fN((anchor / o - 1) * 100, 1)}%`,
      increaseTargetOverOffer: `${fN((tg / o - 1) * 100, 1)}%`,
      monthlyOffer: commaNum(rInt(o / mo)),
      monthlyAnchor: commaNum(rInt(anchor / mo)),
      monthlyTarget: commaNum(rInt(tg / mo)),
      gapToTargetPerYear: rInt(tg - o),
      scriptOpening: `Thank you for the offer. I am excited about the role. Based on the market and what I bring, I was hoping for ${f(anchor)}. Is there flexibility?`,
      scriptIfNoMoney: "If the salary is fixed, can we discuss a signing bonus, extra leave, remote days or a salary review in 6 months?",
    };
  },
});
