/* 3 ODT/RTF Text Readers & Privacy Metadata Remover (port of office_convert.py native tools). */
import * as iconv from "iconv-lite";
import { strToU8 } from "fflate";
import JSZip from "jszip";
import { FileOut, TextOut } from "../shared/report";
import { xErr } from "../shared/xkit";
import {
  Budget,
  DOCX_MIME,
  ODF_MIMES,
  PPTX_MIME,
  XLSX_MIME,
  needInputs,
  openOfficeZip,
  parseXmlDoc,
  readZipBytes,
  stemOf,
  uniqueName,
  writeTxt,
  xmlText,
  type Block,
  type OfficeHandler,
  type Run,
} from "./common";
import { khOffice } from "./kh";
import { runtimeT } from "@/i18n/runtime";

const OUT_MIME: Record<string, string> = {
  docx: DOCX_MIME,
  xlsx: XLSX_MIME,
  pptx: PPTX_MIME,
  ...ODF_MIMES,
};

const RTF_SKIP = new Set([
  "fonttbl",
  "colortbl",
  "stylesheet",
  "info",
  "pict",
  "object",
  "header",
  "headerl",
  "headerr",
  "headerf",
  "footer",
  "footerl",
  "footerr",
  "footerf",
  "private",
  "themedata",
  "datastore",
  "latentstyles",
  "listtable",
  "listoverridetable",
  "rsidtbl",
  "generator",
  "xmlnstbl",
  "fldinst",
  "filetbl",
  "revtbl",
  "pgptbl",
  "colorschememapping",
  "falt",
  "panose",
  "bkmkstart",
  "bkmkend",
  "shpinst",
  "nonshppict",
  "blipuid",
  "mmathPr",
  "wgrffmtfilter",
  "userprops",
  "xmlopen",
]);

const RTF_CHARS: Record<string, string> = {
  par: "\n",
  line: "\n",
  sect: "\n\n",
  page: "\n\n",
  tab: "\t",
  cell: "\t",
  row: "\n",
  emspace: " ",
  enspace: " ",
  qmspace: " ",
  lquote: "\u2018",
  rquote: "\u2019",
  ldblquote: "\u201c",
  rdblquote: "\u201d",
  endash: "\u2013",
  emdash: "\u2014",
  bullet: "\u2022",
  zwj: "\u200d",
  zwnj: "\u200c",
};

const CODEPAGES: Record<number, string> = {
  437: "cp437",
  850: "cp850",
  874: "cp874",
  932: "cp932",
  936: "gbk",
  949: "cp949",
  950: "cp950",
  1250: "cp1250",
  1251: "cp1251",
  1252: "cp1252",
  1253: "cp1253",
  1254: "cp1254",
  1255: "cp1255",
  1256: "cp1256",
  1257: "cp1257",
  1258: "cp1258",
  10000: "macroman",
  65001: "utf8",
};

function decodeCodepage(bytes: number[], codec: string): string {
  if (!bytes.length) return "";
  try {
    return iconv.decode(Buffer.from(bytes), codec);
  } catch {
    return iconv.decode(Buffer.from(bytes), "win1252");
  }
}

function rtfText(data: Uint8Array): string {
  let text = "";
  for (let i = 0; i < data.length; i++) text += String.fromCharCode(data[i]);
  let codec = "cp1252";
  const out: string[] = [];
  let pending: number[] = [];
  const stack: Array<[boolean, number]> = [];
  let skip = false;
  let uc = 1;
  let skipChars = 0;

  const flush = () => {
    if (pending.length) {
      out.push(decodeCodepage(pending, codec));
      pending = [];
    }
  };

  const re = /\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([^a-zA-Z])|([{}])|([^\\{}]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const [, word, num, hexa, sym, brace, plain] = m;
    if (brace === "{") {
      stack.push([skip, uc]);
      if (stack.length > 500) throw xErr("DOCUMENT_TOO_LARGE", runtimeT("engineErrors.office.thisRtfFileIsNested"));
    } else if (brace === "}") {
      flush();
      const top = stack.pop();
      if (top) [skip, uc] = top;
    } else if (word) {
      if (word === "ansicpg" && num) codec = CODEPAGES[Number(num)] ?? codec;
      else if (word === "uc" && num) uc = Math.max(0, Math.min(8, Number(num)));
      else if (RTF_SKIP.has(word)) skip = true;
      else if (word === "u" && num !== undefined && !skip) {
        flush();
        const rawN = Number(num);
        const cp = rawN < 0 ? rawN + 65536 : rawN;
        out.push(cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : "\ufffd");
        skipChars = uc;
      } else if (RTF_CHARS[word] && !skip) {
        flush();
        out.push(RTF_CHARS[word]);
      }
    } else if (hexa) {
      if (skipChars) skipChars--;
      else if (!skip) pending.push(parseInt(hexa, 16));
    } else if (sym) {
      if (sym === "*") skip = true;
      else if ((sym === "\\" || sym === "{" || sym === "}") && !skip) {
        flush();
        out.push(sym);
      } else if (sym === "~" && !skip) {
        flush();
        out.push("\u00a0");
      } else if (sym === "_" && !skip) {
        flush();
        out.push("\u2011");
      } else if ((sym === "\r" || sym === "\n") && !skip) {
        flush();
        out.push("\n");
      }
    } else if (plain && !skip) {
      flush();
      let p = plain.replace(/[\r\n]/g, "");
      if (skipChars) {
        const cut = Math.min(skipChars, p.length);
        p = p.slice(cut);
        skipChars -= cut;
      }
      out.push(p);
    }
  }
  flush();
  return `${out
    .join("")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "")}\n`;
}

function collectOdfRuns(el: Element, out: Run[], depth = 0): void {
  if (depth > 60) return;
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 3) {
      if (child.nodeValue) out.push({ text: xmlText(child.nodeValue) });
    } else if (child.nodeType === 1) {
      const c = child as Element;
      const local = c.localName;
      if (local === "s") {
        const cnt = Math.min(200, Number(c.getAttribute("text:c") ?? c.getAttribute("c") ?? "1") || 1);
        out.push({ text: " ".repeat(cnt) });
      } else if (local === "tab") {
        out.push({ text: "\t" });
      } else if (local === "line-break") {
        out.push({ text: "", br: true });
      } else if (local === "note" || local === "note-body") {
        // skip footnote bodies inline
      } else {
        collectOdfRuns(c, out, depth + 1);
      }
    }
  }
}

async function readOdt(data: Uint8Array, budget: Budget): Promise<Block[]> {
  const zip = await openOfficeZip(data, "odt");
  const xmlBytes = await readZipBytes(zip, "content.xml");
  const doc = parseXmlDoc(xmlBytes);
  const body = Array.from(doc.getElementsByTagName("*")).find((e) => e.localName === "text");
  const blocks: Block[] = [];
  if (!body) return blocks;

  const walk = (parent: Element, level: number, ordered: boolean, inList: boolean, depth: number) => {
    if (depth > 60) return;
    for (const el of Array.from(parent.children)) {
      const local = el.localName;
      if (local === "h") {
        const runs: Run[] = [];
        collectOdfRuns(el, runs);
        const n = Math.min(6, Math.max(1, Number(el.getAttribute("text:outline-level") ?? el.getAttribute("outline-level") ?? 1) || 1));
        blocks.push({ type: "para", runs, kind: `h${n}`, level: 0, ordered: false });
        budget.block(runs.reduce((s, r) => s + r.text.length, 0));
      } else if (local === "p") {
        const runs: Run[] = [];
        collectOdfRuns(el, runs);
        blocks.push({ type: "para", runs, kind: inList ? "li" : "p", level, ordered });
        budget.block(runs.reduce((s, r) => s + r.text.length, 0));
      } else if (local === "list") {
        walkItems(el, level, depth + 1);
      } else if (local === "table") {
        const rows: Run[][][] = [];
        for (const tr of Array.from(el.getElementsByTagName("*")).filter((x) => x.localName === "table-row")) {
          const cells: Run[][] = [];
          for (const tc of Array.from(tr.children).filter((x) => x.localName === "table-cell")) {
            const runs: Run[] = [];
            Array.from(tc.getElementsByTagName("*"))
              .filter((x) => x.localName === "p")
              .forEach((p, k) => {
                if (k) runs.push({ text: "", br: true });
                collectOdfRuns(p, runs);
              });
            cells.push(runs);
          }
          if (cells.length) rows.push(cells.slice(0, 200));
        }
        if (rows.length) {
          blocks.push({ type: "table", rows, header: false });
          budget.block();
        }
      } else if (["section", "index-body", "table-of-content", "alphabetical-index"].includes(local)) {
        walk(el, level, ordered, inList, depth + 1);
      }
    }
  };

  const walkItems = (lst: Element, level: number, depth: number) => {
    for (const item of Array.from(lst.children).filter((x) => x.localName === "list-item")) {
      for (const sub of Array.from(item.children)) {
        if (sub.localName === "list") walkItems(sub, level + 1, depth + 1);
        else {
          const runs: Run[] = [];
          if (sub.localName === "p" || sub.localName === "h") {
            collectOdfRuns(sub, runs);
            blocks.push({ type: "para", runs, kind: "li", level: Math.min(level, 8), ordered: false });
            budget.block(runs.reduce((s, r) => s + r.text.length, 0));
          }
        }
      }
    }
  };

  walk(body, 0, false, false, 0);
  return blocks;
}

const CORE_MIN = (title: string) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${title}</cp:coreProperties>`;
const APP_MIN =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>';
const CUSTOM_MIN =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>';
const META_MIN = (title: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.3"><office:meta>${title}</office:meta></office:document-meta>`;

const META_FIELDS: Array<[string, string]> = [
  ["creator", "author"],
  ["lastModifiedBy", "last editor"],
  ["Company", "company"],
  ["Manager", "manager"],
  ["title", "title"],
  ["subject", "subject"],
  ["keywords", "keywords"],
  ["description", "comments"],
  ["Template", "template"],
  ["Application", "application"],
];

export const CONVERT_HANDLERS: Record<string, OfficeHandler> = {
  "rtf-to-txt": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".rtf"], "RTF document");
    const data = up[0].bytes;
    const head = new TextDecoder("latin1").decode(data.subarray(0, 64)).trimStart();
    if (!head.startsWith("{\\rtf")) throw xErr("NOT_RTF", runtimeT("engineErrors.office.thisFileIsNotAn"));
    const text = rtfText(data);
    if (!text.trim()) throw xErr("EMPTY_TEXT", runtimeT("engineErrors.office.noTextWasFoundIn"));
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return new TextOut(text, `${stemOf(up[0].name)}.txt`, "text/plain", { characters: text.length, words });
  },

  "odt-to-txt": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".odt"], "OpenDocument text");
    const blocks = await readOdt(up[0].bytes, new Budget());
    const text = writeTxt(blocks, true, Boolean(p.blankLines ?? true));
    if (!text.trim()) throw xErr("EMPTY_TEXT", runtimeT("engineErrors.office.noTextWasFoundIn2"));
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return new TextOut(text, `${stemOf(up[0].name)}.txt`, "text/plain", { characters: text.length, words });
  },

  "remove-office-metadata": async (p, files) => {
    const up = await needInputs(files, 1, 10, [".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp"], "Office file");
    const keepTitle = Boolean(p.keepTitle);
    const anonymize = Boolean(p.anonymizeReviewers ?? true);
    const results: Array<{ name: string; data: Uint8Array; ext: string }> = [];
    const used = new Set<string>();
    const allCleared: string[] = [];

    for (const item of up) {
      const ext = item.name.slice(item.name.lastIndexOf(".")).toLowerCase();
      const kind = ext.slice(1);
      const src = await openOfficeZip(item.bytes, kind);
      const dst = new JSZip();
      const odf = kind in ODF_MIMES;
      const cleared: string[] = [];
      const addCleared = (k: string) => {
        if (!cleared.includes(k)) cleared.push(k);
      };

      for (const [n, entry] of Object.entries(src.files)) {
        if (entry.dir) continue;
        const low = n.toLowerCase();
        if ((odf && low.startsWith("thumbnails/")) || (!odf && low.startsWith("docprops/thumbnail"))) {
          addCleared(khOffice("thumbnail"));
          continue;
        }
        let blob = await entry.async("uint8array");
        if ((odf && low === "meta.xml") || (!odf && ["docprops/core.xml", "docprops/app.xml", "docprops/custom.xml"].includes(low))) {
          const text = new TextDecoder("utf-8", { fatal: false }).decode(blob);
          for (const [tag, label] of META_FIELDS) {
            if (new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>[^<]+<`).test(text)) addCleared(khOffice(label));
          }
          if (/<(?:\w+:)?(?:initial-creator|creation-date|created|modified|date)\b[^>]*>[^<]+</.test(text)) addCleared(khOffice("dates"));
          if (low.includes("custom.xml") && text.toLowerCase().includes("<property")) addCleared(khOffice("custom properties"));
          const tm = text.match(/<(?:dc:)?title[^>]*>([^<]+)</);
          const titleXml = tm && keepTitle ? `<dc:title>${tm[1]}</dc:title>` : "";
          const outXml = odf
            ? META_MIN(titleXml)
            : low.endsWith("core.xml")
              ? CORE_MIN(titleXml)
              : low.endsWith("app.xml")
                ? APP_MIN
                : CUSTOM_MIN;
          blob = strToU8(outXml);
        } else if (low === "_rels/.rels" && !odf) {
          blob = strToU8(new TextDecoder().decode(blob).replace(/<Relationship\b[^>]*thumbnail[^>]*\/>/g, ""));
        } else if (
          anonymize &&
          low.endsWith(".xml") &&
          (low.startsWith("word/") || low.startsWith("xl/comments") || low.startsWith("ppt/comment") || low === "content.xml")
        ) {
          const txt = new TextDecoder("utf-8", { fatal: false }).decode(blob);
          const next = odf
            ? txt.replace(/<dc:creator>[^<]*<\/dc:creator>/g, "<dc:creator>Author</dc:creator>")
            : txt.replace(/\b(w:author|w:initials)="[^"]*"/g, '$1="Author"').replace(/<author>[^<]*<\/author>/g, "<author>Author</author>");
          if (next !== txt) addCleared(khOffice("reviewer names"));
          blob = strToU8(next);
        }
        dst.file(n, blob, { compression: n === "mimetype" ? "STORE" : "DEFLATE" });
      }
      const cleaned = await dst.generateAsync({ type: "uint8array" });
      results.push({ name: uniqueName(`${stemOf(item.name)}-clean${ext}`, used), data: cleaned, ext });
      for (const c of cleared) if (!allCleared.includes(c)) allCleared.push(c);
    }

    const meta = { files: results.length, cleared: allCleared.length ? allCleared.join(", ") : "nothing to remove" };
    if (results.length === 1) {
      return new FileOut(new Blob([results[0].data.slice().buffer], { type: OUT_MIME[results[0].ext.slice(1)] }), results[0].name, meta);
    }
    const zipDst = new JSZip();
    for (const r of results) zipDst.file(r.name, r.data);
    const zBytes = await zipDst.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([zBytes.slice().buffer], { type: "application/zip" }), "clean-documents.zip", {
      ...meta,
      preview: results.slice(0, 20).map((r) => r.name),
    });
  },
};
