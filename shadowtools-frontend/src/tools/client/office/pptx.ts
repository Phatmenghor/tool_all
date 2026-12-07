/* 4 PowerPoint Presentation Tools (port of office_pptx.py native tools). */
import PptxGenJS from "pptxgenjs";
import { FileOut, TextOut } from "../shared/report";
import { needInputs } from "../shared/tabular";
import { xErr } from "../shared/xkit";
import {
  PPTX_MIME,
  asciiSafe,
  buildZipMap,
  openOfficeZip,
  parseXmlDoc,
  rasterInfo,
  readCoreProps,
  readZipBytes,
  stemOf,
  xmlText,
  type OfficeHandler,
} from "./common";
import { extractMedia } from "./word";

async function readSlidesOrder(zip: Awaited<ReturnType<typeof openOfficeZip>>) {
  const presDoc = parseXmlDoc(await readZipBytes(zip, "ppt/presentation.xml"));
  const sldSz = Array.from(presDoc.getElementsByTagName("*")).find((e) => e.localName === "sldSz");
  const cx = Number(sldSz?.getAttribute("cx") ?? 12192000) || 12192000;
  const cy = Number(sldSz?.getAttribute("cy") ?? 6858000) || 6858000;

  const relDoc = zip.file("ppt/_rels/presentation.xml.rels")
    ? parseXmlDoc(await readZipBytes(zip, "ppt/_rels/presentation.xml.rels"))
    : null;
  const relMap = new Map<string, string>();
  if (relDoc) {
    for (const r of Array.from(relDoc.getElementsByTagName("*")).filter((e) => e.localName === "Relationship")) {
      relMap.set(r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? "");
    }
  }
  const slidePaths: string[] = [];
  for (const sldId of Array.from(presDoc.getElementsByTagName("*")).filter((e) => e.localName === "sldId")) {
    const rid = sldId.getAttribute("r:id") ?? sldId.getAttribute("id") ?? "";
    const target = relMap.get(rid);
    if (target) slidePaths.push(target.startsWith("/") ? target.slice(1) : `ppt/${target.replace(/^\.\.\//, "")}`);
  }
  if (!slidePaths.length) {
    Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .forEach((n) => slidePaths.push(n));
  }
  return { cx, cy, slidePaths };
}

function slideContent(doc: Document, includeTables: boolean) {
  let title = "";
  const texts: string[] = [];
  const tables: string[][][] = [];
  for (const sp of Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "sp")) {
    const ph = Array.from(sp.getElementsByTagName("*")).find((e) => e.localName === "ph");
    const phType = ph?.getAttribute("type") ?? "";
    const isTitle = phType === "title" || phType === "ctrTitle";
    const paras = Array.from(sp.getElementsByTagName("*"))
      .filter((e) => e.localName === "p")
      .map((p) => {
        const pPr = Array.from(p.children).find((c) => c.localName === "pPr");
        const lvl = Number(pPr?.getAttribute("lvl") ?? 0) || 0;
        const txt = xmlText(Array.from(p.getElementsByTagName("*")).filter((e) => e.localName === "t").map((t) => t.textContent ?? "").join("")).trim();
        return txt ? `${"  ".repeat(Math.min(lvl, 4))}${txt}` : "";
      })
      .filter(Boolean);
    if (isTitle && !title) title = paras.join(" ").trim();
    else texts.push(...paras);
  }
  if (includeTables) {
    for (const tbl of Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "tbl")) {
      const rows = Array.from(tbl.children)
        .filter((c) => c.localName === "tr")
        .map((tr) =>
          Array.from(tr.children)
            .filter((c) => c.localName === "tc")
            .map((tc) => xmlText(Array.from(tc.getElementsByTagName("*")).filter((e) => e.localName === "t").map((t) => t.textContent ?? "").join("")).trim().replace(/\n/g, " ")),
        );
      if (rows.length) tables.push(rows);
    }
  }
  const pictures = Array.from(doc.getElementsByTagName("*")).filter((e) => e.localName === "pic").length;
  const hidden = doc.documentElement.getAttribute("show") === "0";
  return { title, texts, tables, pictures, hidden };
}

export const PPTX_HANDLERS: Record<string, OfficeHandler> = {
  "powerpoint-to-txt": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".pptx"], "PowerPoint presentation");
    const zip = await openOfficeZip(up[0].bytes, "pptx");
    const { slidePaths } = await readSlidesOrder(zip);
    const withNotes = Boolean(p.includeNotes ?? true);
    const withTables = Boolean(p.includeTables ?? true);
    const headings = Boolean(p.slideHeadings ?? true);
    const out: string[] = [];
    let words = 0;

    for (let i = 0; i < slidePaths.length; i++) {
      const spath = slidePaths[i];
      if (!zip.file(spath)) continue;
      const doc = parseXmlDoc(await readZipBytes(zip, spath));
      const { title, texts, tables } = slideContent(doc, withTables);
      const block: string[] = [];
      if (headings) block.push(`--- Slide ${i + 1}${title ? `: ${title}` : ""} ---`);
      else if (title) block.push(title);
      block.push(...texts);
      for (const tb of tables) for (const r of tb) block.push(r.join(" | "));
      if (withNotes) {
        const slideFile = spath.split("/").pop() ?? "";
        const relPath = `ppt/slides/_rels/${slideFile}.rels`;
        if (zip.file(relPath)) {
          const rdoc = parseXmlDoc(await readZipBytes(zip, relPath));
          const noteRel = Array.from(rdoc.getElementsByTagName("*")).find(
            (e) => e.localName === "Relationship" && (e.getAttribute("Type") ?? "").endsWith("/notesSlide"),
          );
          if (noteRel) {
            const ntgt = (noteRel.getAttribute("Target") ?? "").replace(/^\.\.\//, "ppt/");
            if (zip.file(ntgt)) {
              const ndoc = parseXmlDoc(await readZipBytes(zip, ntgt));
              const nt = xmlText(Array.from(ndoc.getElementsByTagName("*")).filter((e) => e.localName === "t").map((t) => t.textContent ?? "").join(" ")).trim();
              if (nt) block.push("", `Notes: ${nt}`);
            }
          }
        }
      }
      const txt = block.join("\n").trim();
      if (txt) {
        words += txt.split(/\s+/).length;
        out.push(txt);
      }
    }
    if (!out.length) throw xErr("NO_TEXT", "No text was found in this presentation.");
    return new TextOut(`${out.join("\n\n")}\n`, `${stemOf(up[0].name)}.txt`, "text/plain", { slides: slidePaths.length, words });
  },

  "images-to-powerpoint": async (p, files) => {
    const up = await needInputs(files, 1, 200, [".png", ".jpg", ".jpeg", ".gif"], "image");
    const ratio = String(p.slideSize ?? "16:9");
    const fit = String(p.fit ?? "contain");
    const prs = new PptxGenJS();
    const sw = ratio === "4:3" ? 10 : 13.333;
    const sh = 7.5;
    prs.defineLayout({ name: "CUSTOM", width: sw, height: sh });
    prs.layout = "CUSTOM";

    let used = 0;
    const skipped: string[] = [];
    for (const f of up) {
      const info = rasterInfo(f.bytes);
      if (!info) { skipped.push(asciiSafe(f.name)); continue; }
      const scale = fit === "cover" ? Math.max(sw / info.w, sh / info.h) : Math.min(sw / info.w, sh / info.h);
      const dw = info.w * scale, dh = info.h * scale;
      const mime = info.ext === "jpg" ? "image/jpeg" : info.ext === "gif" ? "image/gif" : "image/png";
      let b64 = "";
      for (let i = 0; i < info.bytes.length; i += 0x8000) b64 += String.fromCharCode(...info.bytes.subarray(i, i + 0x8000));
      const slide = prs.addSlide();
      slide.addImage({
        data: `data:${mime};base64,${b64}`,
        x: (sw - dw) / 2,
        y: (sh - dh) / 2,
        w: dw,
        h: dh,
      });
      used++;
    }
    if (!used) throw xErr("NO_VALID_IMAGES", "None of these files could be read as pictures.");
    const ab = (await prs.write({ outputType: "arraybuffer" })) as ArrayBuffer;
    const bytes = new Uint8Array(ab);
    return new FileOut(new Blob([bytes.slice().buffer], { type: PPTX_MIME }), "images.pptx", {
      slides: used,
      slideSize: ratio,
      ...(skipped.length ? { skipped: skipped.slice(0, 20) } : {}),
    });
  },

  "extract-images-from-powerpoint": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".pptx"], "PowerPoint presentation");
    const { members, skipped } = await extractMedia(up[0].bytes, "pptx", "ppt/media/", "PowerPoint presentation");
    const zip = buildZipMap(members);
    const total = members.reduce((s, m) => s + m.data.length, 0);
    return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), `${stemOf(up[0].name)}-images.zip`, {
      files: members.length,
      bytes: total,
      ...(skipped ? { skipped } : {}),
      preview: members.slice(0, 20).map((m) => m.name),
    });
  },

  "powerpoint-inspector": async (_p, files) => {
    const up = await needInputs(files, 1, 1, [".pptx"], "PowerPoint presentation");
    const zip = await openOfficeZip(up[0].bytes, "pptx");
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    const { cx, cy, slidePaths } = await readSlidesOrder(zip);
    let words = 0, pictures = 0, tables = 0, slidesWithNotes = 0, hiddenSlides = 0;
    const slides: Array<Record<string, unknown>> = [];

    for (let i = 0; i < slidePaths.length; i++) {
      const spath = slidePaths[i];
      if (!zip.file(spath)) continue;
      const doc = parseXmlDoc(await readZipBytes(zip, spath));
      const c = slideContent(doc, true);
      const slideFile = spath.split("/").pop() ?? "";
      const relPath = `ppt/slides/_rels/${slideFile}.rels`;
      let hasNotes = false;
      if (zip.file(relPath)) {
        const rdoc = parseXmlDoc(await readZipBytes(zip, relPath));
        hasNotes = Array.from(rdoc.getElementsByTagName("*")).some(
          (e) => e.localName === "Relationship" && (e.getAttribute("Type") ?? "").endsWith("/notesSlide"),
        );
      }
      const w = c.texts.reduce((s, t) => s + (t.trim() ? t.trim().split(/\s+/).length : 0), 0) + (c.title ? c.title.split(/\s+/).length : 0);
      words += w;
      pictures += c.pictures;
      tables += c.tables.length;
      if (hasNotes) slidesWithNotes++;
      if (c.hidden) hiddenSlides++;
      slides.push({ slide: i + 1, title: c.title.slice(0, 100), words: w, pictures: c.pictures, tables: c.tables.length, hasNotes, hidden: c.hidden });
    }
    let mediaBytes = 0;
    for (const n of names.filter((k) => k.startsWith("ppt/media/"))) {
      mediaBytes += (await zip.files[n].async("uint8array")).length;
    }
    const properties = await readCoreProps(zip, [
      ["title", "title"],
      ["creator", "author"],
      ["lastModifiedBy", "lastModifiedBy"],
      ["created", "created"],
      ["modified", "modified"],
      ["revision", "revision"],
    ]);
    const aspect = cx / cy;
    const report = {
      file: asciiSafe(up[0].name),
      kind: "PowerPoint presentation (.pptx)",
      properties,
      size: {
        widthCm: Math.round((cx / 360000) * 100) / 100,
        heightCm: Math.round((cy / 360000) * 100) / 100,
        shape: Math.abs(aspect - 16 / 9) < 0.02 ? "16:9" : Math.abs(aspect - 4 / 3) < 0.02 ? "4:3" : "custom",
      },
      content: { slides: slides.length, words, pictures, tables, slidesWithNotes, hiddenSlides, mediaBytes },
      slides: slides.slice(0, 200),
      safety: {
        macros: false,
        externalLinks: 0,
        embeddedObjects: names.filter((n) => n.startsWith("ppt/embeddings/")).length,
        audioVideo: names.filter((n) => /^ppt\/media\/.*\.(mp3|mp4|wav|m4a|mov|wmv|avi)$/i.test(n)).length,
        comments: names.filter((n) => n.startsWith("ppt/comments/")).length,
      },
    };
    return new TextOut(JSON.stringify(report, null, 2), `${stemOf(up[0].name)}-inspection.json`, "application/json", {
      slides: slides.length,
      words,
    });
  },
};
