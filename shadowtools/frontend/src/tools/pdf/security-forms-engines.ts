import { PDFDocument } from "@cantoo/pdf-lib";
import { loadPdfLibDocument, pdfBlob, stemOf } from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";
import { runtimeT } from "@/i18n/runtime";

export async function protectPdfWithPassword(
  file: File,
  options: {
    userPassword: string;
    ownerPassword?: string;
    allowPrinting?: boolean;
    allowCopying?: boolean;
    allowModifying?: boolean;
    sourcePassword?: string;
  },
): Promise<GeneratedPdfOutput> {
  const pwd = options.userPassword ?? "";
  if (!pwd) {
    throw new Error(runtimeT("engineErrors.pdf.pleaseEnterAUserPassword"));
  }
  const doc = await loadPdfLibDocument(file, options.sourcePassword);
  await doc.encrypt({
    userPassword: pwd,
    ownerPassword: options.ownerPassword || pwd,
    permissions: {
      printing: options.allowPrinting === false ? false : "highResolution",
      copying: options.allowCopying !== false,
      modifying: options.allowModifying === true,
      annotating: options.allowModifying === true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: false,
    },
  });
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_protected.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}

export async function unlockProtectedPdf(file: File, password: string): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  // Copy into a brand-new PDFDocument so the security / /Encrypt dictionary is completely stripped
  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(src, src.getPageIndices());
  for (const p of copied) clean.addPage(p);
  const title = src.getTitle();
  const author = src.getAuthor();
  const subject = src.getSubject();
  const keywords = src.getKeywords();
  const creator = src.getCreator();
  if (title) clean.setTitle(title);
  if (author) clean.setAuthor(author);
  if (subject) clean.setSubject(subject);
  if (keywords) clean.setKeywords(keywords.split(/[\s,;]+/).filter(Boolean));
  if (creator) clean.setCreator(creator);
  const saved = await clean.save();
  return { filename: `${stemOf(file.name)}_unlocked.pdf`, blob: pdfBlob(saved), pageCount: clean.getPageCount() };
}
