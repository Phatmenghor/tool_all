/* Document block model and renderers of the API documentation tools: Markdown, self-contained HTML (no scripts), AsciiDoc,
 * reStructuredText, JSON and a Latin-only PDF. Every user string is escaped for the target format; text is always data. */
import { fail } from "./spec";

/** Inline text: a plain string (always escaped) or a code span. */
export type Inline = string | { code: string };
export type Cell = Inline | Inline[];
export type Block =
  | { t: "h"; level: 1 | 2 | 3 | 4 | 5 | 6; text: string; id?: string }
  | { t: "p"; text: Cell }
  | { t: "ul"; items: Cell[] }
  | { t: "table"; head: string[]; rows: Cell[][] }
  | { t: "code"; lang: string; text: string }
  | { t: "note"; text: string };

export const code = (s: string): Inline => ({ code: s });
const parts = (c: Cell): Inline[] => (Array.isArray(c) ? c : [c]);
const plainOf = (c: Cell): string =>
  parts(c)
    .map((p) => (typeof p === "string" ? p : p.code))
    .join("");

const oneLine = (s: string): string =>
  s
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/\u0000/g, "")
    .trim();

// ------------------------------------------------------------------ Markdown

export function escMd(s: string): string {
  return s
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/\u0000/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/^(\s*)>/, "$1&gt;")
    .replace(/([\\`*_[\]#|~])/g, "\\$1")
    .replace(/^(\s*)([-+.])/g, "$1\\$2")
    .replace(/^(\d+)\./, "$1\\.");
}
/** Headings keep plain `[...]` (Keep a Changelog uses `## [1.0.0]`) but never a link target. */
export const escMdHeading = (s: string): string => escMd(s).replace(/\\\[/g, "[").replace(/\\\]/g, "]").replace(/\]\(/g, "]\\(");
export function mdCode(s: string): string {
  const t = oneLine(s);
  if (!t) return "";
  const longest = Math.max(0, ...(t.match(/`+/g) ?? []).map((x) => x.length));
  const fence = "`".repeat(longest + 1);
  const pad = t.startsWith("`") || t.endsWith("`") ? " " : "";
  return `${fence}${pad}${t.replace(/\|/g, "&#124;")}${pad}${fence}`;
}
const mdInline = (c: Cell): string =>
  parts(c)
    .map((p) => (typeof p === "string" ? escMd(p) : mdCode(p.code)))
    .join("");
export function mdFence(text: string, lang: string): string {
  const longest = Math.max(2, ...(text.match(/`{3,}/g) ?? []).map((x) => x.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang.replace(/[^\w+-]/g, "")}\n${text.replace(/\u0000/g, "")}\n${f}`;
}
export function toMarkdown(blocks: Block[], opts: { tables?: boolean } = {}): string {
  const out: string[] = [];
  const tables = opts.tables !== false;
  for (const b of blocks) {
    if (b.t === "h") out.push(`${"#".repeat(b.level)} ${escMdHeading(b.text.trim())}`);
    else if (b.t === "p") out.push(mdInline(b.text));
    else if (b.t === "note") out.push(`> ${escMd(b.text)}`);
    else if (b.t === "ul") out.push(b.items.map((i) => `- ${mdInline(i)}`).join("\n"));
    else if (b.t === "code") out.push(mdFence(b.text, b.lang));
    else if (!tables)
      out.push(b.rows.map((r) => `- ${r.map((c, i) => `${escMd(b.head[i] ?? "")}: ${mdInline(c)}`).join("; ")}`).join("\n"));
    else {
      const cell = (c: Cell): string => mdInline(c) || " ";
      out.push(
        [
          `| ${b.head.map((h) => escMd(h)).join(" | ")} |`,
          `| ${b.head.map(() => "---").join(" | ")} |`,
          ...b.rows.map((r) => `| ${b.head.map((_, i) => cell(r[i] ?? "")).join(" | ")} |`),
        ].join("\n"),
      );
    }
  }
  return out.join("\n\n") + "\n";
}

// ------------------------------------------------------------------ HTML

export function escHtml(s: string): string {
  return String(s)
    .replace(/\u0000/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\u1780-\u17ff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "section";
const htmlInline = (c: Cell): string =>
  parts(c)
    .map((p) => (typeof p === "string" ? escHtml(p) : `<code>${escHtml(p.code)}</code>`))
    .join("");
const CSS = `:root{color-scheme:light dark;--bg:#fff;--fg:#1b1f24;--mut:#57606a;--line:#d0d7de;--code:#f6f8fa;--acc:#0b5fff}
@media (prefers-color-scheme:dark){:root{--bg:#0d1117;--fg:#e6edf3;--mut:#9da7b3;--line:#30363d;--code:#161b22;--acc:#58a6ff}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:60rem;margin:0 auto;padding:2rem 1.25rem 4rem}nav{border:1px solid var(--line);border-radius:8px;padding:.75rem 1.25rem;margin:1rem 0 2rem}
nav ul{margin:.25rem 0;padding-left:1.25rem}a{color:var(--acc)}h1,h2,h3,h4{line-height:1.25}h2{border-bottom:1px solid var(--line);padding-bottom:.3rem;margin-top:2.2rem}
table{border-collapse:collapse;width:100%;margin:1rem 0;display:block;overflow-x:auto}th,td{border:1px solid var(--line);padding:.4rem .6rem;text-align:left;vertical-align:top}th{background:var(--code)}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em}code{background:var(--code);padding:.1em .3em;border-radius:4px}
pre{background:var(--code);padding:.9rem 1rem;border-radius:8px;overflow-x:auto;border:1px solid var(--line)}pre code{background:none;padding:0}
.note{border-left:4px solid var(--acc);background:var(--code);padding:.6rem 1rem;border-radius:4px;color:var(--mut)}`;
export function toHtml(blocks: Block[], o: { title: string; lang?: string; toc?: boolean }): string {
  const ids = new Map<string, number>();
  const idFor = (t: string): string => {
    const base = slug(t);
    const n = (ids.get(base) ?? 0) + 1;
    ids.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  const body: string[] = [];
  const toc: { level: number; text: string; id: string }[] = [];
  for (const b of blocks) {
    if (b.t === "h") {
      const id = idFor(b.text);
      if (b.level >= 2 && b.level <= 3) toc.push({ level: b.level, text: b.text, id });
      body.push(`<h${b.level} id="${id}">${escHtml(b.text)}</h${b.level}>`);
    } else if (b.t === "p") body.push(`<p>${htmlInline(b.text)}</p>`);
    else if (b.t === "note") body.push(`<p class="note">${escHtml(b.text)}</p>`);
    else if (b.t === "ul") body.push(`<ul>${b.items.map((i) => `<li>${htmlInline(i)}</li>`).join("")}</ul>`);
    else if (b.t === "code")
      body.push(`<pre><code class="language-${escHtml(b.lang.replace(/[^\w+-]/g, ""))}">${escHtml(b.text)}</code></pre>`);
    else
      body.push(
        `<table><thead><tr>${b.head.map((h) => `<th>${escHtml(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${b.head.map((_, i) => `<td>${htmlInline(r[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
      );
  }
  const nav =
    o.toc !== false && toc.length > 1
      ? `<nav aria-label="Contents"><ul>${toc.map((t) => `<li style="margin-left:${(t.level - 2) * 1.2}rem"><a href="#${t.id}">${escHtml(t.text)}</a></li>`).join("")}</ul></nav>`
      : "";
  const first = body.findIndex((x) => x.startsWith("<h1"));
  if (first >= 0) body.splice(first + 1, 0, nav);
  else body.unshift(nav);
  return `<!doctype html>\n<html lang="${escHtml(o.lang ?? "en")}">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="referrer" content="no-referrer">\n<title>${escHtml(o.title)}</title>\n<style>${CSS}</style>\n</head>\n<body>\n<main>\n${body.join("\n")}\n</main>\n</body>\n</html>\n`;
}

// ------------------------------------------------------------------ AsciiDoc

const escAdoc = (s: string): string =>
  oneLine(s)
    .replace(/([\\*_`#+[\]<>{}|^~])/g, "\\$1")
    .replace(/^([=.*-])/, "\\$1");
/** The escapers trim, so the spaces next to inline code have to be put back ("in the `X` header"). */
const keepEdges = (s: string, esc: (t: string) => string): string => {
  const body = esc(s);
  if (!body) return /\s/.test(s) ? " " : "";
  return `${/^\s/.test(s) ? " " : ""}${body}${/\s$/.test(s) ? " " : ""}`;
};
const adocInline = (c: Cell): string =>
  parts(c)
    .map((p) =>
      typeof p === "string" ? keepEdges(p, escAdoc) : p.code ? `\`+${p.code.replace(/\+/g, "\\+").replace(/\r?\n/g, " ")}+\`` : "",
    )
    .join("")
    .trim();
export function toAsciiDoc(blocks: Block[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.t === "h") out.push(`${"=".repeat(b.level)} ${escAdoc(b.text)}`);
    else if (b.t === "p") out.push(adocInline(b.text));
    else if (b.t === "note") out.push(`NOTE: ${escAdoc(b.text)}`);
    else if (b.t === "ul") out.push(b.items.map((i) => `* ${adocInline(i)}`).join("\n"));
    else if (b.t === "code") out.push(`[source,${b.lang.replace(/[^\w+-]/g, "")}]\n----\n${b.text.replace(/^----$/gm, "-----")}\n----`);
    else
      out.push(
        `[options="header"]\n|===\n${b.head.map((h) => `|${escAdoc(h)}`).join(" ")}\n\n${b.rows.map((r) => b.head.map((_, i) => `|${adocInline(r[i] ?? "").replace(/\|/g, "\\|")}`).join("\n")).join("\n\n")}\n|===`,
      );
  }
  return out.join("\n\n") + "\n";
}

// ------------------------------------------------------------------ reStructuredText

const escRst = (s: string): string =>
  oneLine(s)
    .replace(/([\\*`|_])/g, "\\$1")
    .replace(/^(\s*)([-+*:.#=])/, "$1\\$2");
const rstInline = (c: Cell): string =>
  parts(c)
    .map((p) => (typeof p === "string" ? keepEdges(p, escRst) : p.code ? `\`\`${p.code.replace(/\r?\n/g, " ")}\`\`` : ""))
    .join("")
    .trim();
const ind = (t: string, n = 3): string =>
  t
    .split("\n")
    .map((l) => (l ? " ".repeat(n) + l : l))
    .join("\n");
export function toRst(blocks: Block[]): string {
  const out: string[] = [];
  const mark = ["=", "=", "-", "~", "^", '"', "'"];
  for (const b of blocks) {
    if (b.t === "h") {
      const t = escRst(b.text);
      const line = mark[b.level].repeat(Math.max(3, [...t].length));
      out.push(b.level === 1 ? `${line}\n${t}\n${line}` : `${t}\n${line}`);
    } else if (b.t === "p") out.push(rstInline(b.text));
    else if (b.t === "note") out.push(`.. note::\n\n${ind(escRst(b.text))}`);
    else if (b.t === "ul") out.push(b.items.map((i) => `* ${rstInline(i)}`).join("\n"));
    else if (b.t === "code")
      out.push(`.. code-block:: ${b.lang.replace(/[^\w+-]/g, "") || "text"}\n\n${ind(b.text.replace(/\u0000/g, ""))}`);
    else
      out.push(
        `.. list-table::\n   :header-rows: 1\n\n${[b.head.map((h) => escRst(h)), ...b.rows.map((r) => b.head.map((_, i) => rstInline(r[i] ?? "") || "\\ "))].map((r) => r.map((c, i) => `   ${i === 0 ? "*" : " "} - ${c}`).join("\n")).join("\n")}`,
      );
  }
  return out.join("\n\n") + "\n";
}

export type DocFormat = "markdown" | "html" | "asciidoc" | "rst" | "json";
export const DOC_FORMATS: readonly DocFormat[] = ["markdown", "html", "asciidoc", "rst", "json"];
export const DOC_EXT: Record<DocFormat, { ext: string; mime: string }> = {
  markdown: { ext: "md", mime: "text/markdown" },
  html: { ext: "html", mime: "text/html" },
  asciidoc: { ext: "adoc", mime: "text/plain" },
  rst: { ext: "rst", mime: "text/plain" },
  json: { ext: "json", mime: "application/json" },
};
export function render(blocks: Block[], format: DocFormat, title: string, o: { tables?: boolean; toc?: boolean } = {}): string {
  switch (format) {
    case "markdown":
      return toMarkdown(blocks, o);
    case "html":
      return toHtml(blocks, { title, toc: o.toc });
    case "asciidoc":
      return toAsciiDoc(blocks);
    case "rst":
      return toRst(blocks);
    default:
      return (
        JSON.stringify(
          {
            title,
            blocks: blocks.map((b) =>
              b.t === "p"
                ? { ...b, text: plainOf(b.text) }
                : b.t === "ul"
                  ? { ...b, items: b.items.map(plainOf) }
                  : b.t === "table"
                    ? { ...b, rows: b.rows.map((r) => r.map(plainOf)) }
                    : b,
            ),
          },
          null,
          2,
        ) + "\n"
      );
  }
}

// ------------------------------------------------------------------ PDF (Latin only)

export function nonLatin(text: string): string[] {
  return [
    ...new Set([...text].filter((ch) => ch.codePointAt(0)! > 0xff && !/[\u2010-\u2015\u2018-\u201d\u2022\u2026\u20ac\u2122]/.test(ch))),
  ];
}
const WIN = (s: string): string =>
  s
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/[^\u0009\u000a\u0020-\u007e\u00a0-\u00ff\u20ac\u2122]/gu, "?");

/** Renders the document as a real, paginated PDF with the built-in Latin fonts. Returns the Blob. */
export async function toPdfBlob(blocks: Block[], title: string): Promise<{ blob: Blob; pages: number; replaced: number }> {
  const md = blocks;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.setProperties({ title: WIN(title).slice(0, 100), creator: "Learning Mode" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const maxW = W - M * 2;
  let y = M;
  let replaced = 0;
  const safe = (t: string): string => {
    const r = WIN(t);
    for (const ch of r) if (ch === "?") replaced++;
    return r;
  };
  const lineH = (size: number): number => size * 1.35;
  const need = (h: number): void => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const write = (text: string, size: number, font: "helvetica" | "courier", style: "normal" | "bold", indent = 0): void => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    const lines = text.split("\n").flatMap((l) => (l === "" ? [""] : (doc.splitTextToSize(l, maxW - indent) as string[])));
    for (const l of lines.slice(0, 5000)) {
      need(lineH(size));
      doc.text(l, M + indent, y + size);
      y += lineH(size);
    }
  };
  for (const b of md) {
    if (b.t === "h") {
      y += b.level <= 2 ? 10 : 5;
      need(40);
      write(safe(b.text), [0, 22, 17, 14, 12, 11, 10][b.level] ?? 11, "helvetica", "bold");
      y += 3;
    } else if (b.t === "p") {
      write(safe(plainOf(b.text)), 10.5, "helvetica", "normal");
      y += 5;
    } else if (b.t === "note") {
      write(safe("Note: " + b.text), 10, "helvetica", "normal", 8);
      y += 5;
    } else if (b.t === "ul") {
      for (const i of b.items) write(safe("* " + plainOf(i)), 10.5, "helvetica", "normal", 10);
      y += 5;
    } else if (b.t === "code") {
      write(safe(b.text), 8.5, "courier", "normal", 6);
      y += 6;
    } else {
      write(safe(b.head.join(" | ")), 9, "courier", "bold");
      for (const r of b.rows) write(safe(b.head.map((_, i) => plainOf(r[i] ?? "")).join(" | ")), 9, "courier", "normal");
      y += 6;
    }
    if (doc.getNumberOfPages() > 400)
      fail("TOO_LONG", ["The PDF would exceed 400 pages; export fewer endpoints.", "PDF នឹងលើស 400 ទំព័រ សូមនាំចេញ endpoint តិចជាងនេះ។"]);
  }
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`${safe(title).slice(0, 70)}  -  ${p} / ${pages}`, W / 2, H - 22, { align: "center" });
  }
  return { blob: doc.output("blob"), pages, replaced };
}
