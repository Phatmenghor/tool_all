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
  if (title) clean.setTitle(title);
  if (author) clean.setAuthor(author);
  const saved = await clean.save();
  return { filename: `${stemOf(file.name)}_unlocked.pdf`, blob: pdfBlob(saved), pageCount: clean.getPageCount() };
}

export async function fillPdfAcroForms(
  file: File,
  options: {
    fieldValues: Record<string, string | boolean>;
    flattenAfterFill?: boolean;
    password?: string;
  },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const form = doc.getForm();
  for (const [name, val] of Object.entries(options.fieldValues ?? {})) {
    try {
      const field = form.getField(name);
      const ctor = field.constructor?.name ?? "";
      const unknownField = field as unknown as {
        check?: () => void;
        uncheck?: () => void;
        select?: (v: string) => void;
        setText?: (v: string) => void;
      };
      if (ctor.includes("CheckBox") || typeof unknownField.check === "function") {
        if (val) unknownField.check?.();
        else unknownField.uncheck?.();
      } else if (
        ctor.includes("Dropdown") ||
        ctor.includes("OptionList") ||
        ctor.includes("RadioGroup") ||
        typeof unknownField.select === "function"
      ) {
        if (typeof val === "string" && val) {
          unknownField.select?.(val);
        }
      } else if (typeof unknownField.setText === "function") {
        unknownField.setText(String(val ?? ""));
      }
    } catch {
      /* ignore unknown or read-only fields */
    }
  }
  if (options.flattenAfterFill) {
    form.flatten();
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_filled.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}

export async function flattenPdfAcroForms(file: File, password?: string): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, password);
  const form = doc.getForm();
  if (form.getFields().length > 0) {
    form.flatten();
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_forms_flattened.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}
