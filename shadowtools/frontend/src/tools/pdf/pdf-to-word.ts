/* PDF to Word (.docx) in the browser: pulls the real text out of the PDF (headings detected by size, lines joined into paragraphs,
 * one page break per PDF page) and writes a clean editable document. Pictures, columns, tables and exact fonts are not rebuilt,
 * and a scanned PDF with no selectable text cannot be converted. */
import JSZip from "jszip";
import { extractPdfPagesText, stemOf } from "./pdf-shared";
import { runtimeT } from "@/i18n/runtime";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const para = (text: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;

/** Lines that continue a sentence are merged into one paragraph. */
export function joinLines(lines: string[], headings: Set<string>): { text: string; heading: boolean }[] {
  const out: { text: string; heading: boolean }[] = [];
  for (const line of lines) {
    const t = line.replace(/\s+/g, " ").trim();
    if (!t) continue;
    const heading = headings.has(line);
    const prev = out[out.length - 1];
    if (prev && !prev.heading && !heading && !/[.!?:;)\]”"]$/.test(prev.text) && /^[a-z0-9(,]/.test(t)) prev.text += ` ${t}`;
    else out.push({ text: t, heading });
  }
  return out;
}

export async function pdfToWord(
  file: Blob,
  name: string,
  options: { pages?: string; password?: string } = {},
): Promise<{ filename: string; blob: Blob; pageCount: number; paragraphs: number }> {
  const { pageCount, pages } = await extractPdfPagesText(file, { pages: options.pages, password: options.password });
  const body: string[] = [];
  let paragraphs = 0;
  pages.forEach((p, i) => {
    if (i > 0) body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    for (const b of joinLines(p.lines, new Set(p.headings))) {
      body.push(para(b.text, b.heading ? "Heading2" : undefined));
      paragraphs++;
    }
  });
  if (!paragraphs) throw new Error(runtimeT("engineErrors.pdf.noSelectableTextWasFound"));

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/_rels/document.xml.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  );
  zip.file(
    "word/styles.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style></w:styles>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  return { filename: `${stemOf(name)}.docx`, blob, pageCount, paragraphs };
}
