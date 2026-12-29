/* 9 Word Document Tools (port of office_word.py). */
import JSZip from "jszip";
import MarkdownIt from "markdown-it";
import { FileOut, TextOut } from "../shared/report";
import { xErr } from "../shared/xkit";
import {
  Budget,
  DOCX_MIME,
  asciiSafe,
  buildZipMap,
  countWords,
  escXml,
  needInputs,
  openOfficeZip,
  parseXmlDoc,
  rasterInfo,
  readCoreProps,
  readZipBytes,
  safeLink,
  stemOf,
  uniqueName,
  writeTxt,
  xmlText,
  type Block,
  type OfficeHandler,
  type Run,
} from "./common";
import { khOffice, pageLang } from "./kh";
import { runtimeT } from "@/i18n/runtime";

const PAGE_CSS =
  "body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Khmer',sans-serif;line-height:1.6;max-width:50rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #bbb;padding:.35rem .6rem;vertical-align:top}th{background:#f2f2f2}pre,code{font-family:ui-monospace,Consolas,monospace}pre{background:#f6f6f6;padding:.8rem;overflow:auto}blockquote{border-left:4px solid #ccc;margin-left:0;padding-left:1rem;color:#444}img{max-width:100%;height:auto}";

function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function parseRelsMap(xml: Uint8Array): Map<string, { target: string; type: string; external: boolean }> {
  const map = new Map<string, { target: string; type: string; external: boolean }>();
  const doc = parseXmlDoc(xml);
  for (const rel of Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "Relationship")) {
    const id = rel.getAttribute("Id") ?? "";
    const target = rel.getAttribute("Target") ?? "";
    const type = rel.getAttribute("Type") ?? "";
    const external = rel.getAttribute("TargetMode") === "External";
    if (id) map.set(id, { target, type, external });
  }
  return map;
}

function readNumOrdering(numXml: Uint8Array): Map<string, boolean> {
  const ordered = new Map<string, boolean>();
  try {
    const doc = parseXmlDoc(numXml);
    const absFmt = new Map<string, string>();
    for (const ab of Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "abstractNum")) {
      const aid = ab.getAttribute("w:abstractNumId") ?? ab.getAttribute("abstractNumId") ?? "";
      const lvl0 = Array.from(ab.getElementsByTagName("*")).find((e) => e.localName === "lvl");
      const nf = lvl0 ? Array.from(lvl0.getElementsByTagName("*")).find((e) => e.localName === "numFmt") : null;
      const val = nf?.getAttribute("w:val") ?? nf?.getAttribute("val") ?? "bullet";
      if (aid) absFmt.set(aid, val);
    }
    for (const num of Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "num")) {
      const nid = num.getAttribute("w:numId") ?? num.getAttribute("numId") ?? "";
      const absRef = Array.from(num.getElementsByTagName("*")).find((e) => e.localName === "abstractNumId");
      const aid = absRef?.getAttribute("w:val") ?? absRef?.getAttribute("val") ?? "";
      const fmt = absFmt.get(aid) ?? "bullet";
      if (nid) ordered.set(nid, fmt !== "bullet" && fmt !== "none");
    }
  } catch {
    /* ignore numbering errors */
  }
  return ordered;
}

function collectRunEl(r: Element, link: string | null): Run[] {
  const rPr = Array.from(r.children).find((c) => c.localName === "rPr");
  const hasPr = (n: string) => {
    const el = rPr ? Array.from(rPr.children).find((c) => c.localName === n) : null;
    if (!el) return false;
    const v = el.getAttribute("w:val") ?? el.getAttribute("val");
    return v !== "0" && v !== "false" && v !== "none";
  };
  const bold = hasPr("b");
  const italic = hasPr("i");
  const underline = hasPr("u");
  const strike = hasPr("strike");
  const rFonts = rPr ? Array.from(rPr.children).find((c) => c.localName === "rFonts") : null;
  const fName = (rFonts?.getAttribute("w:ascii") ?? rFonts?.getAttribute("ascii") ?? "").toLowerCase();
  const code = ["consolas", "courier new", "courier", "monaco", "menlo"].includes(fName);

  const out: Run[] = [];
  for (const child of Array.from(r.children)) {
    if (child.localName === "t" || child.localName === "delText") {
      if (child.textContent) out.push({ text: xmlText(child.textContent), bold, italic, underline, strike, code, link });
    } else if (child.localName === "tab") {
      out.push({ text: "    ", bold, italic, underline, strike, code, link });
    } else if (child.localName === "br" || child.localName === "cr") {
      out.push({ text: "", br: true });
    }
  }
  return out;
}

function collectParaRuns(p: Element, rels: Map<string, { target: string; type: string; external: boolean }>): Run[] {
  const runs: Run[] = [];
  for (const child of Array.from(p.children)) {
    if (child.localName === "r") {
      runs.push(...collectRunEl(child, null));
    } else if (child.localName === "hyperlink") {
      const rid = child.getAttribute("r:id") ?? child.getAttribute("id") ?? "";
      const link = safeLink(rels.get(rid)?.target);
      for (const sr of Array.from(child.children).filter((c) => c.localName === "r")) {
        runs.push(...collectRunEl(sr, link));
      }
    }
  }
  return runs;
}

async function readDocx(data: Uint8Array, budget: Budget, wantImages = true): Promise<Block[]> {
  const zip = await openOfficeZip(data, "docx");
  const docBytes = await readZipBytes(zip, "word/document.xml");
  const doc = parseXmlDoc(docBytes);
  const rels = zip.file("word/_rels/document.xml.rels")
    ? parseRelsMap(await readZipBytes(zip, "word/_rels/document.xml.rels"))
    : new Map<string, { target: string; type: string; external: boolean }>();
  const numMap = zip.file("word/numbering.xml")
    ? readNumOrdering(await readZipBytes(zip, "word/numbering.xml"))
    : new Map<string, boolean>();

  const body = Array.from(doc.getElementsByTagName("*")).find((e) => e.localName === "body");
  if (!body) return [];
  const blocks: Block[] = [];

  for (const child of Array.from(body.children)) {
    if (child.localName === "p") {
      const pPr = Array.from(child.children).find((c) => c.localName === "pPr");
      const pStyle = pPr ? Array.from(pPr.children).find((c) => c.localName === "pStyle") : null;
      const styleVal = pStyle?.getAttribute("w:val") ?? pStyle?.getAttribute("val") ?? "";
      const runs = collectParaRuns(child, rels);
      const numPr = pPr ? Array.from(pPr.children).find((c) => c.localName === "numPr") : null;
      const numIdEl = numPr ? Array.from(numPr.children).find((c) => c.localName === "numId") : null;
      const ilvlEl = numPr ? Array.from(numPr.children).find((c) => c.localName === "ilvl") : null;
      const numId = numIdEl?.getAttribute("w:val") ?? numIdEl?.getAttribute("val") ?? "";
      const isList = Boolean(numId && numId !== "0");
      const level = Number(ilvlEl?.getAttribute("w:val") ?? ilvlEl?.getAttribute("val") ?? 0) || 0;
      const ordered = numMap.get(numId) ?? false;

      let kind = "p";
      const hm = styleVal.match(/^Heading(\d)$/i) ?? styleVal.match(/^Heading\s*(\d)$/i);
      if (hm) kind = `h${Math.min(6, Math.max(1, Number(hm[1])))}`;
      else if (styleVal.toLowerCase() === "title") kind = "h1";
      else if (styleVal.toLowerCase().includes("quote")) kind = "quote";
      else if (isList) kind = "li";

      const hasPageBr = Array.from(child.getElementsByTagName("*")).some(
        (e) => e.localName === "br" && (e.getAttribute("w:type") ?? e.getAttribute("type")) === "page",
      );
      if (hasPageBr && !runs.length) {
        blocks.push({ type: "para", runs: [], kind: "pagebreak", level: 0, ordered: false });
        budget.block();
      } else if (runs.length || kind !== "p") {
        if (runs.length || kind === "li") {
          blocks.push({ type: "para", runs, kind, level, ordered });
          budget.block(runs.reduce((s, r) => s + r.text.length, 0));
        }
      } else {
        blocks.push({ type: "para", runs: [], kind: "p", level: 0, ordered: false });
        budget.block();
      }

      if (wantImages) {
        for (const blip of Array.from(child.getElementsByTagName("*")).filter((e) => e.localName === "blip")) {
          const rid = blip.getAttribute("r:embed") ?? blip.getAttribute("embed") ?? "";
          const rel = rels.get(rid);
          if (rel && !rel.external) {
            const path = rel.target.startsWith("/") ? rel.target.slice(1) : `word/${rel.target.replace(/^\.\//, "")}`;
            const f = zip.file(path);
            if (f) {
              const info = rasterInfo(await f.async("uint8array"));
              if (info && budget.image(info.bytes.length)) {
                blocks.push({ type: "img", bytes: info.bytes, ext: info.ext, alt: "", width: info.w, height: info.h });
                budget.block();
              }
            }
          }
        }
      }
    } else if (child.localName === "tbl") {
      const rows: Run[][][] = [];
      for (const tr of Array.from(child.children)
        .filter((c) => c.localName === "tr")
        .slice(0, 2000)) {
        const rowCells: Run[][] = [];
        for (const tc of Array.from(tr.children)
          .filter((c) => c.localName === "tc")
          .slice(0, 100)) {
          const cellRuns: Run[] = [];
          Array.from(tc.children)
            .filter((c) => c.localName === "p")
            .forEach((p, idx) => {
              if (idx && cellRuns.length) cellRuns.push({ text: "", br: true });
              cellRuns.push(...collectParaRuns(p, rels));
            });
          rowCells.push(cellRuns);
        }
        if (rowCells.length) rows.push(rowCells);
      }
      if (rows.length) {
        blocks.push({ type: "table", rows, header: rows.length > 1 });
        const tChars = rows.reduce((s, r) => s + r.reduce((cs, c) => cs + c.reduce((rs, rn) => rs + rn.text.length, 0), 0), 0);
        budget.block(tChars);
      }
    }
  }
  while (
    blocks.length &&
    blocks[blocks.length - 1].type === "para" &&
    !(blocks[blocks.length - 1] as { runs: Run[] }).runs.length &&
    (blocks[blocks.length - 1] as { kind: string }).kind === "p"
  ) {
    blocks.pop();
  }
  return blocks;
}

function htmlRuns(runs: Run[]): string {
  return runs
    .map((r) => {
      if (r.br) return "<br>";
      let t = escXml(r.text);
      if (r.code) t = `<code>${t}</code>`;
      if (r.bold) t = `<strong>${t}</strong>`;
      if (r.italic) t = `<em>${t}</em>`;
      if (r.underline) t = `<u>${t}</u>`;
      if (r.strike) t = `<s>${t}</s>`;
      const href = safeLink(r.link);
      if (href) t = `<a href="${escXml(href)}" rel="noopener noreferrer">${t}</a>`;
      return t;
    })
    .join("");
}

function writeHtmlDoc(blocks: Block[], title: string, fullPage: boolean, images: boolean): string {
  const out: string[] = [];
  const stack: string[] = [];
  const closeLists = (keep = 0) => {
    while (stack.length > keep) out.push(`</li></${stack.pop()}>`);
  };
  for (const b of blocks) {
    if (b.type === "para" && b.kind === "li") {
      const want = b.ordered ? "ol" : "ul";
      const lvl = Math.min(b.level, 8);
      closeLists(lvl + 1);
      if (stack.length === lvl + 1) {
        if (stack[stack.length - 1] !== want) closeLists(lvl);
        else out.push("</li>");
      }
      while (stack.length < lvl + 1) {
        out.push(`<${want}>`);
        stack.push(want);
      }
      out.push(`<li>${htmlRuns(b.runs)}`);
      continue;
    }
    closeLists();
    if (b.type === "para") {
      if (b.kind === "hr" || b.kind === "pagebreak") out.push("<hr>");
      else if (/^h[1-6]$/.test(b.kind)) out.push(`<${b.kind}>${htmlRuns(b.runs)}</${b.kind}>`);
      else if (b.kind === "quote") out.push(`<blockquote><p>${htmlRuns(b.runs)}</p></blockquote>`);
      else if (b.kind === "code") out.push(`<pre><code>${escXml(b.runs.map((r) => (r.br ? "\n" : r.text)).join(""))}</code></pre>`);
      else if (b.runs.length) out.push(`<p>${htmlRuns(b.runs)}</p>`);
    } else if (b.type === "table") {
      const rows = b.rows
        .map((row, ri) => {
          const tag = b.header && ri === 0 ? "th" : "td";
          return `<tr>${row.map((c) => `<${tag}>${htmlRuns(c)}</${tag}>`).join("")}</tr>`;
        })
        .join("");
      out.push(`<table>${rows}</table>`);
    } else if (b.type === "img" && images) {
      const mime = b.ext === "jpg" ? "image/jpeg" : b.ext === "gif" ? "image/gif" : "image/png";
      out.push(`<p><img alt="${escXml(b.alt)}" src="data:${mime};base64,${toBase64(b.bytes)}"></p>`);
    }
  }
  closeLists();
  const body = out.join("\n");
  if (!fullPage) return `${body}\n`;
  return `<!DOCTYPE html>\n<html lang="${pageLang()}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">\n<title>${escXml(title || khOffice("Document"))}</title>\n<style>${PAGE_CSS}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
}

function mdText(s: string): string {
  return s.replace(/([\\`*_[\]<>|~])/g, "\\$1");
}

function mdRuns(runs: Run[], cell = false): string {
  return runs
    .map((r) => {
      if (r.br) return cell ? "<br>" : "  \n";
      let t = r.code ? `\`${r.text.replace(/`/g, "\\`")}\`` : mdText(r.text);
      if (r.bold) t = `**${t}**`;
      if (r.italic) t = `*${t}*`;
      if (r.strike) t = `~~${t}~~`;
      const href = safeLink(r.link);
      if (href) t = `[${t || href}](${href})`;
      return t;
    })
    .join("");
}

function writeMarkdownDoc(blocks: Block[], imagesMode: string): string {
  const lines: string[] = [];
  const counters = new Map<number, number>();
  let prevLi = false;
  for (const b of blocks) {
    const isLi = b.type === "para" && b.kind === "li";
    if (!isLi) counters.clear();
    if (isLi) {
      const lvl = Math.min(b.level, 8);
      for (const k of [...counters.keys()]) if (k > lvl) counters.delete(k);
      let marker = "-";
      if (b.ordered) {
        const next = (counters.get(lvl) ?? 0) + 1;
        counters.set(lvl, next);
        marker = `${next}.`;
      }
      if (!prevLi) lines.push("");
      lines.push(`${"  ".repeat(lvl)}${marker} ${mdRuns(b.runs)}`);
      prevLi = true;
      continue;
    }
    prevLi = false;
    lines.push("");
    if (b.type === "para") {
      if (/^h[1-6]$/.test(b.kind)) lines.push(`${"#".repeat(Number(b.kind[1]))} ${mdRuns(b.runs).replace(/  \n/g, " ")}`);
      else if (b.kind === "hr") lines.push("---");
      else if (b.kind === "pagebreak") lines.push("");
      else if (b.kind === "quote") lines.push(...(mdRuns(b.runs) || "").split("\n").map((ln) => `> ${ln}`));
      else if (b.kind === "code") {
        const code = b.runs.map((r) => (r.br ? "\n" : r.text)).join("");
        lines.push("```", code, "```");
      } else {
        const txt = mdRuns(b.runs);
        lines.push(txt.trim() ? txt : "");
      }
    } else if (b.type === "table") {
      const ncols = Math.max(0, ...b.rows.map((r) => r.length));
      if (!ncols) {
        lines.pop();
        continue;
      }
      const rows = b.rows.map((r) => r.map((c) => mdRuns(c, true)).concat(Array(Math.max(0, ncols - r.length)).fill("")));
      lines.push(`| ${rows[0].join(" | ")} |`, `| ${Array(ncols).fill("---").join(" | ")} |`);
      for (const r of rows.slice(1)) lines.push(`| ${r.join(" | ")} |`);
    } else if (b.type === "img") {
      if (imagesMode === "placeholder") lines.push("*[picture]*");
      else lines.pop();
    }
  }
  return `${lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "")}\n`;
}

function runToDocxXml(r: Run, linkRels: Array<{ id: string; target: string }>, forceBold = false): string {
  if (r.br) return "<w:r><w:br/></w:r>";
  const rPrParts: string[] = [];
  if (r.bold || forceBold) rPrParts.push("<w:b/>");
  if (r.italic) rPrParts.push("<w:i/>");
  if (r.underline) rPrParts.push('<w:u w:val="single"/>');
  if (r.strike) rPrParts.push("<w:strike/>");
  if (r.code) rPrParts.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
  const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
  const wRun = `<w:r>${rPr}<w:t xml:space="preserve">${escXml(r.text)}</w:t></w:r>`;
  const href = safeLink(r.link);
  if (href) {
    const rid = `rId${10 + linkRels.length}`;
    linkRels.push({ id: rid, target: href });
    return `<w:hyperlink r:id="${rid}">${wRun}</w:hyperlink>`;
  }
  return wRun;
}

async function buildDocxBytes(blocks: Block[], font = "Calibri", size = 11, title = ""): Promise<Uint8Array> {
  const halfPt = Math.round(size * 2);
  const linkRels: Array<{ id: string; target: string }> = [];
  const bodyXml: string[] = [];

  for (const b of blocks) {
    if (b.type === "para") {
      if (b.kind === "pagebreak") {
        bodyXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        continue;
      }
      const runsXml = b.runs.map((r) => runToDocxXml(r, linkRels)).join("");
      if (/^h[1-6]$/.test(b.kind)) {
        bodyXml.push(`<w:p><w:pPr><w:pStyle w:val="Heading${b.kind[1]}"/></w:pPr>${runsXml}</w:p>`);
      } else if (b.kind === "li") {
        const numId = b.ordered ? 2 : 1;
        bodyXml.push(
          `<w:p><w:pPr><w:numPr><w:ilvl w:val="${Math.min(b.level, 8)}"/><w:numId w:val="${numId}"/></w:numPr></w:pPr>${runsXml}</w:p>`,
        );
      } else {
        bodyXml.push(`<w:p>${runsXml}</w:p>`);
      }
    } else if (b.type === "table") {
      const ncols = Math.max(0, ...b.rows.map((r) => r.length));
      if (!ncols) continue;
      const trs = b.rows
        .map((row, ri) => {
          const tcs = Array.from({ length: ncols }, (_, ci) => {
            const cellRuns = (row[ci] ?? []).map((r) => runToDocxXml(r, linkRels, b.header && ri === 0)).join("");
            return `<w:tc><w:p>${cellRuns}</w:p></w:tc>`;
          }).join("");
          return `<w:tr>${tcs}</w:tr>`;
        })
        .join("");
      bodyXml.push(`<w:tbl>${trs}</w:tbl>`);
    }
  }

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
  );
  zip.file(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escXml(title.slice(0, 200))}</dc:title></cp:coreProperties>`,
  );
  const relEntries = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    ...linkRels.map(
      (lr) =>
        `<Relationship Id="${lr.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escXml(lr.target)}" TargetMode="External"/>`,
    ),
  ].join("");
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relEntries}</Relationships>`,
  );
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${escXml(font)}" w:hAnsi="${escXml(font)}"/><w:sz w:val="${halfPt}"/></w:rPr></w:rPrDefault></w:docDefaults>${[1, 2, 3, 4, 5, 6].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:rPr><w:b/><w:sz w:val="${Math.max(22, 36 - n * 2)}"/></w:rPr></w:style>`).join("")}</w:styles>`,
  );
  zip.file(
    "word/numbering.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${bodyXml.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

function docMeta(blocks: Block[], budget: Budget): Record<string, unknown> {
  return {
    paragraphs: blocks.filter((b) => b.type === "para" && b.runs.length > 0).length,
    tables: blocks.filter((b) => b.type === "table").length,
    pictures: blocks.filter((b) => b.type === "img").length,
    words: countWords(blocks),
    ...(budget.skippedImages ? { picturesSkipped: budget.skippedImages } : {}),
  };
}

function readTxtBlocks(text: string, mode: string, budget: Budget): Block[] {
  const norm = xmlText(text.replace(/\r\n/g, "\n").replace(/\r/g, "\n"), 10_000_000);
  const blocks: Block[] = [];
  if (mode === "paragraph") {
    for (const chunk of norm.split(/\n\s*\n/)) {
      const c = chunk.replace(/^\n+|\n+$/g, "");
      if (!c.trim()) continue;
      const runs: Run[] = [];
      c.split("\n").forEach((ln, i) => {
        if (i) runs.push({ text: "", br: true });
        runs.push({ text: ln });
      });
      blocks.push({ type: "para", runs, kind: "p", level: 0, ordered: false });
      budget.block(c.length);
    }
  } else {
    for (const ln of norm.split("\n")) {
      blocks.push({ type: "para", runs: ln ? [{ text: ln }] : [], kind: "p", level: 0, ordered: false });
      budget.block(ln.length);
    }
  }
  return blocks;
}

function readMarkdownBlocks(text: string, budget: Budget): Block[] {
  const md = new MarkdownIt("commonmark", { html: false, linkify: false }).enable(["table", "strikethrough"]);
  const tokens = md.parse(xmlText(text.replace(/\r\n/g, "\n").replace(/\r/g, "\n"), 10_000_000), {});
  const blocks: Block[] = [];
  const lists: boolean[] = [];
  let quote = 0;
  let inFirst = false;

  const parseInline = (
    children: Array<{ type: string; content: string; attrGet?: (n: string) => string | number | null }> | null,
  ): Run[] => {
    const out: Run[] = [];
    let bold = 0,
      italic = 0,
      strike = 0;
    const links: Array<string | null> = [];
    for (const t of children ?? []) {
      const l = links.length ? links[links.length - 1] : null;
      if (t.type === "text") out.push({ text: xmlText(t.content), bold: bold > 0, italic: italic > 0, strike: strike > 0, link: l });
      else if (t.type === "code_inline")
        out.push({ text: xmlText(t.content), bold: bold > 0, italic: italic > 0, strike: strike > 0, code: true, link: l });
      else if (t.type === "softbreak") out.push({ text: " " });
      else if (t.type === "hardbreak") out.push({ text: "", br: true });
      else if (t.type === "strong_open") bold++;
      else if (t.type === "strong_close") bold = Math.max(0, bold - 1);
      else if (t.type === "em_open") italic++;
      else if (t.type === "em_close") italic = Math.max(0, italic - 1);
      else if (t.type === "s_open") strike++;
      else if (t.type === "s_close") strike = Math.max(0, strike - 1);
      else if (t.type === "link_open") links.push(safeLink(String(t.attrGet?.("href") ?? "")));
      else if (t.type === "link_close") links.pop();
    }
    return out;
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === "bullet_list_open" || t.type === "ordered_list_open") lists.push(t.type === "ordered_list_open");
    else if (t.type === "bullet_list_close" || t.type === "ordered_list_close") lists.pop();
    else if (t.type === "list_item_open") inFirst = true;
    else if (t.type === "blockquote_open") quote++;
    else if (t.type === "blockquote_close") quote = Math.max(0, quote - 1);
    else if (t.type === "heading_open") {
      const inline = tokens[i + 1];
      blocks.push({
        type: "para",
        runs: parseInline(inline.children),
        kind: `h${Math.min(6, Number(t.tag.slice(1)))}`,
        level: 0,
        ordered: false,
      });
      budget.block(inline.content.length);
      i += 2;
    } else if (t.type === "paragraph_open") {
      const inline = tokens[i + 1];
      const runs = parseInline(inline.children);
      if (lists.length) {
        blocks.push({
          type: "para",
          runs,
          kind: inFirst ? "li" : "p",
          level: Math.min(lists.length - 1, 8),
          ordered: lists[lists.length - 1],
        });
        inFirst = false;
      } else {
        blocks.push({ type: "para", runs, kind: quote ? "quote" : "p", level: 0, ordered: false });
      }
      budget.block(inline.content.length);
      i += 2;
    } else if (t.type === "fence" || t.type === "code_block") {
      const runs: Run[] = [];
      t.content
        .replace(/\n$/, "")
        .split("\n")
        .forEach((ln, k) => {
          if (k) runs.push({ text: "", br: true });
          runs.push({ text: ln, code: true });
        });
      blocks.push({ type: "para", runs, kind: "code", level: 0, ordered: false });
      budget.block(t.content.length);
    } else if (t.type === "hr") {
      blocks.push({ type: "para", runs: [], kind: "hr", level: 0, ordered: false });
      budget.block();
    } else if (t.type === "table_open") {
      const rows: Run[][][] = [];
      let header = false;
      let j = i + 1;
      while (j < tokens.length && tokens[j].type !== "table_close") {
        if (tokens[j].type === "tr_open") rows.push([]);
        else if ((tokens[j].type === "th_open" || tokens[j].type === "td_open") && rows.length) {
          rows[rows.length - 1].push(parseInline(tokens[j + 1].children));
          if (tokens[j].type === "th_open") header = true;
          j++;
        }
        j++;
      }
      if (rows.length) {
        blocks.push({ type: "table", rows, header });
        budget.block();
      }
      i = j;
    }
  }
  return blocks;
}

function readHtmlBlocks(markup: string, budget: Budget): Block[] {
  const doc = new DOMParser().parseFromString(markup.slice(0, 5_000_000), "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,svg").forEach((n) => n.remove());
  const blocks: Block[] = [];
  const walk = (root: Node) => {
    for (const node of Array.from(root.childNodes)) {
      if (node.nodeType === 3) {
        const txt = (node.nodeValue ?? "").replace(/\s+/g, " ").trim();
        if (txt) {
          blocks.push({ type: "para", runs: [{ text: xmlText(txt) }], kind: "p", level: 0, ordered: false });
          budget.block(txt.length);
        }
      } else if (node.nodeType === 1) {
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        if (/^h[1-6]$/.test(tag)) {
          const t = xmlText((el.textContent ?? "").trim());
          blocks.push({ type: "para", runs: t ? [{ text: t }] : [], kind: tag, level: 0, ordered: false });
          budget.block(t.length);
        } else if (tag === "p" || tag === "blockquote") {
          const t = xmlText((el.textContent ?? "").trim());
          if (t) {
            blocks.push({ type: "para", runs: [{ text: t }], kind: tag === "blockquote" ? "quote" : "p", level: 0, ordered: false });
            budget.block(t.length);
          }
        } else if (tag === "ul" || tag === "ol") {
          for (const li of Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li")) {
            const t = xmlText((li.textContent ?? "").trim());
            blocks.push({ type: "para", runs: t ? [{ text: t }] : [], kind: "li", level: 0, ordered: tag === "ol" });
            budget.block(t.length);
          }
        } else if (tag === "table") {
          const rows: Run[][][] = Array.from(el.querySelectorAll("tr"))
            .map((tr) =>
              Array.from(tr.children)
                .filter((c) => c.tagName.toLowerCase() === "td" || c.tagName.toLowerCase() === "th")
                .map((c) => [{ text: xmlText((c.textContent ?? "").trim()) }]),
            )
            .filter((r) => r.length > 0);
          if (rows.length) {
            blocks.push({ type: "table", rows, header: Boolean(el.querySelector("th")) });
            budget.block();
          }
        } else if (tag === "hr") {
          blocks.push({ type: "para", runs: [], kind: "hr", level: 0, ordered: false });
        } else {
          walk(el);
        }
      }
    }
  };
  walk(doc.body);
  return blocks;
}

async function extractMedia(data: Uint8Array, kind: string, folder: string, label: string) {
  const zip = await openOfficeZip(data, kind);
  const keys = Object.keys(zip.files)
    .filter((n) => n.startsWith(folder) && !zip.files[n].dir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const found: Array<{ ext: string; bytes: Uint8Array }> = [];
  let skipped = 0;
  for (const k of keys.slice(0, 2000)) {
    const dot = k.lastIndexOf(".");
    const ext = dot >= 0 ? k.slice(dot).toLowerCase() : "";
    if (![".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff", ".webp"].includes(ext)) {
      skipped++;
      continue;
    }
    const bytes = await zip.files[k].async("uint8array");
    found.push({ ext: ext.replace(".jpeg", ".jpg").replace(".tiff", ".tif"), bytes });
  }
  if (!found.length) throw xErr("NO_IMAGES", runtimeT("engineErrors.office.noPicturesWereFoundIn", { label }));
  const used = new Set<string>();
  const members = found.map((it, idx) => ({
    name: uniqueName(`image-${String(idx + 1).padStart(3, "0")}${it.ext}`, used),
    data: it.bytes,
  }));
  return { members, skipped };
}

export const WORD_HANDLERS: Record<string, OfficeHandler> = {
  "word-to-txt": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".docx"], "Word document");
    const budget = new Budget();
    const blocks = await readDocx(up[0].bytes, budget, false);
    const text = writeTxt(blocks, Boolean(p.includeTables ?? true), Boolean(p.blankLines ?? true));
    return new TextOut(text, `${stemOf(up[0].name)}.txt`, "text/plain", docMeta(blocks, budget));
  },

  "word-to-html": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".docx"], "Word document");
    const budget = new Budget();
    const embed = String(p.images ?? "embed") === "embed";
    const blocks = await readDocx(up[0].bytes, budget, embed);
    const html = writeHtmlDoc(blocks, stemOf(up[0].name), Boolean(p.fullPage ?? true), embed);
    return new FileOut(new Blob([html], { type: "application/octet-stream" }), `${stemOf(up[0].name)}.html`, docMeta(blocks, budget));
  },

  "word-to-markdown": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".docx"], "Word document");
    const budget = new Budget();
    const ph = String(p.images ?? "placeholder");
    const blocks = await readDocx(up[0].bytes, budget, ph === "placeholder");
    const md = writeMarkdownDoc(blocks, ph);
    return new TextOut(md, `${stemOf(up[0].name)}.md`, "text/markdown", docMeta(blocks, budget));
  },

  "txt-to-word": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".txt", ".text", ".log", ".csv", ".md"], "Text file");
    const text = new TextDecoder("utf-8", { fatal: false }).decode(up[0].bytes);
    const budget = new Budget();
    const blocks = readTxtBlocks(text, String(p.mode ?? "paragraph"), budget);
    if (!blocks.length) throw xErr("EMPTY_TEXT", runtimeT("engineErrors.office.theTextFileHasNo"));
    const docx = await buildDocxBytes(blocks, String(p.font ?? "Calibri"), Number(p.fontSize ?? 11), stemOf(up[0].name));
    return new FileOut(new Blob([docx.slice().buffer], { type: DOCX_MIME }), `${stemOf(up[0].name)}.docx`, {
      ...docMeta(blocks, budget),
      encoding: "utf-8",
    });
  },

  "markdown-to-word": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".md", ".markdown", ".txt"], "Markdown file");
    const text = new TextDecoder("utf-8", { fatal: false }).decode(up[0].bytes);
    const budget = new Budget();
    const blocks = readMarkdownBlocks(text, budget);
    if (!blocks.length) throw xErr("EMPTY_TEXT", runtimeT("engineErrors.office.theMarkdownFileHasNo"));
    const docx = await buildDocxBytes(blocks, String(p.font ?? "Calibri"), Number(p.fontSize ?? 11), stemOf(up[0].name));
    return new FileOut(new Blob([docx.slice().buffer], { type: DOCX_MIME }), `${stemOf(up[0].name)}.docx`, docMeta(blocks, budget));
  },

  "html-to-word": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".html", ".htm", ".xhtml"], "HTML file");
    const text = new TextDecoder("utf-8", { fatal: false }).decode(up[0].bytes);
    const budget = new Budget();
    const blocks = readHtmlBlocks(text, budget);
    if (!blocks.length) throw xErr("EMPTY_TEXT", runtimeT("engineErrors.office.theHtmlPageHasNo"));
    const docx = await buildDocxBytes(blocks, String(p.font ?? "Calibri"), Number(p.fontSize ?? 11), stemOf(up[0].name));
    return new FileOut(new Blob([docx.slice().buffer], { type: DOCX_MIME }), `${stemOf(up[0].name)}.docx`, docMeta(blocks, budget));
  },

  "merge-word-documents": async (p, files) => {
    const up = await needInputs(files, 2, 30, [".docx"], "Word document");
    const budget = new Budget();
    const merged: Block[] = [];
    for (let i = 0; i < up.length; i++) {
      const blocks = await readDocx(up[i].bytes, budget, true);
      if (i > 0 && Boolean(p.pageBreak ?? true)) merged.push({ type: "para", runs: [], kind: "pagebreak", level: 0, ordered: false });
      merged.push(...blocks);
    }
    const docx = await buildDocxBytes(merged, String(p.font ?? "Calibri"), Number(p.fontSize ?? 11), khOffice("Merged document"));
    return new FileOut(new Blob([docx.slice().buffer], { type: DOCX_MIME }), "merged-document.docx", {
      ...docMeta(merged, budget),
      documents: up.length,
    });
  },

  "extract-images-from-word": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".docx"], "Word document");
    const { members, skipped } = await extractMedia(up[0].bytes, "docx", "word/media/", khOffice("Word document"));
    const zip = buildZipMap(members);
    const total = members.reduce((s, m) => s + m.data.length, 0);
    return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), `${stemOf(up[0].name)}-images.zip`, {
      files: members.length,
      bytes: total,
      ...(skipped ? { skipped } : {}),
      preview: members.slice(0, 20).map((m) => m.name),
    });
  },

  "word-inspector": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".docx"], "Word document");
    const zip = await openOfficeZip(up[0].bytes, "docx");
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    const relsBytes = zip.file("word/_rels/document.xml.rels") ? await readZipBytes(zip, "word/_rels/document.xml.rels") : new Uint8Array();
    const relsText = new TextDecoder().decode(relsBytes);
    const budget = new Budget();
    const blocks = await readDocx(up[0].bytes, budget, false);
    const docBytes = await readZipBytes(zip, "word/document.xml");
    const docXml = parseXmlDoc(docBytes);
    const fontSet = new Set<string>();
    for (const partName of ["word/document.xml", "word/styles.xml"]) {
      if (!zip.file(partName)) continue;
      const rawXml = new TextDecoder("utf-8", { fatal: false }).decode(await readZipBytes(zip, partName));
      let m: RegExpExecArray | null;
      const re = /<w:rFonts\b[^>]*\bw:ascii="([^"]+)"/g;
      while ((m = re.exec(rawXml)) !== null) fontSet.add(m[1]);
    }
    const properties = await readCoreProps(
      zip,
      [
        ["title", "title"],
        ["subject", "subject"],
        ["creator", "author"],
        ["lastModifiedBy", "last_modified_by"],
        ["keywords", "keywords"],
        ["description", "comments"],
        ["catalog", "catalog"],
        ["created", "created"],
        ["modified", "modified"],
        ["revision", "revision"],
      ],
      "+00:00",
    );
    const outline = blocks
      .filter((b): b is Extract<Block, { type: "para" }> => b.type === "para" && /^h[1-6]$/.test(b.kind))
      .map((b) => ({
        level: Number(b.kind[1]),
        text: b.runs
          .map((r) => r.text)
          .join("")
          .slice(0, 120),
      }));
    const pgSz = Array.from(docXml.getElementsByTagName("*")).find((e) => e.localName === "pgSz");
    const wTwips = Number(pgSz?.getAttribute("w:w") ?? pgSz?.getAttribute("w") ?? 0);
    const hTwips = Number(pgSz?.getAttribute("w:h") ?? pgSz?.getAttribute("h") ?? 0);
    const words = countWords(blocks);
    const report = {
      file: asciiSafe(up[0].name),
      kind: "Word document (.docx)",
      properties,
      content: {
        paragraphs: blocks.filter((b) => b.type === "para" && b.runs.length > 0).length,
        words,
        characters: budget.chars,
        tables: blocks.filter((b) => b.type === "table").length,
        headings: outline.length,
        listItems: blocks.filter((b) => b.type === "para" && b.kind === "li").length,
        pictures: names.filter((n) => n.startsWith("word/media/")).length,
        sections: Array.from(docXml.getElementsByTagName("*")).filter((e) => e.localName === "sectPr").length || 1,
        fonts: [...fontSet].sort().slice(0, 20),
      },
      outline: outline.slice(0, 60),
      page:
        wTwips && hTwips
          ? {
              widthInches: Math.round((wTwips / 1440) * 100) / 100,
              heightInches: Math.round((hTwips / 1440) * 100) / 100,
              orientation: wTwips > hTwips ? "landscape" : "portrait",
            }
          : null,
      review: {
        trackedInsertions: Array.from(docXml.getElementsByTagName("*")).filter((e) => e.localName === "ins").length,
        trackedDeletions: Array.from(docXml.getElementsByTagName("*")).filter((e) => e.localName === "del").length,
        comments: Number(names.includes("word/comments.xml")),
        footnotes: Number(names.includes("word/footnotes.xml")),
        headersAndFooters: names.filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n)).length,
      },
      safety: {
        macros: false,
        hyperlinks: (relsText.match(/relationships\/hyperlink/g) ?? []).length,
        externalReferences: (relsText.match(/TargetMode="External"/g) ?? []).length,
        embeddedObjects: names.filter((n) => n.startsWith("word/embeddings/")).length,
        parts: names.length,
      },
    };
    return new TextOut(JSON.stringify(report, null, 2), `${stemOf(up[0].name)}-inspection.json`, "application/json", {
      words,
      tables: report.content.tables,
      pictures: report.content.pictures,
    });
  },
};

export { fromBase64 };
