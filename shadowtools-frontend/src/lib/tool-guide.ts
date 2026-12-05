/* Builds the friendly "tool guide" copy (steps, about, limits, FAQ, format pills) for a tool in the active locale.
 * Pure function: no I/O, safe to call from a Server Component. Copy lives in i18n messages (guide.*) so en and kh stay in step.
 * A few tools have bespoke copy (BESPOKE); Image Tools get image-aware copy (guide.img.*: one block per group plus small per-tool extras);
 * Developer Tools get developer-aware copy (guide.dev.*: one block per group plus small per-tool extras);
 * Text Tools get text-aware copy in the same shape (guide.text.*);
 * File & Archive Tools get file-aware copy (guide.file.*: one block per group plus small per-tool extras);
 * every other tool gets copy composed from its definition (files, options, output). */
import { translator, type Locale } from "@/i18n";
import { devExtraKey, devGroupOf } from "@/lib/dev-tools";
import { imageExtraKey, imageGroupOf } from "@/lib/image-tools";
import { textExtraKey, textGroupOf } from "@/lib/text-tools";
import { fileExtraKey, fileGroupOf } from "@/lib/file-tools";
import { officeExtraKey, officeGroupOf } from "@/lib/office-tools";
import { dataExtraKey, dataGroupOf } from "@/lib/data-tools";
import { qrExtraKey, qrGroupOf } from "@/lib/qr-tools";
import { calcExtraKey, calcGroupOf } from "@/lib/calc-tools";
import { timeExtraKey, timeGroupOf } from "@/lib/time-tools";
import { unitExtraKey, unitGroupOf } from "@/lib/unit-tools";
import { randomExtraKey, randomGroupOf } from "@/lib/random-tools";
import { colorExtraKey, colorGroupOf } from "@/lib/color-tools";
import { fontExtraKey, fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import type { ToolDefinitionJson, ToolSummary } from "@/types/catalog";

export interface GuideFaq {
  q: string;
  a: string;
}

export interface ToolGuide {
  about: string;
  steps: string[];
  inputFormats: string[];
  outputFormats: string[];
  limits: string[];
  faqs: GuideFaq[];
  privacy: string;
  clientSide: boolean;
}

/** slug -> i18n prefix holding hand-written copy (about, stepN, limitN, faqNq / faqNa). */
const BESPOKE: Record<string, string> = {
  "pdf-to-word": "guide.pdfToWord",
};

const OCR_TOOL_NAME = "OCR PDF";
const OFFICE_SLUG = /(word|excel|powerpoint|docx|xlsx|pptx|office)/;
const IMAGE_OUTPUT = /^(jpg|jpeg|png|webp|tiff|gif|bmp)$/;
const REBUILD_OUTPUT = /^(docx|xlsx|pptx|html|txt|md|rtf|csv|epub)$/;

const dotted = (ext: string) => (/^[a-z0-9.]+$/i.test(ext) ? `.${ext.toUpperCase()}` : ext.toUpperCase());

export function buildToolGuide({
  tool,
  definition,
  limitations,
  locale,
}: {
  tool: Pick<ToolSummary, "name" | "slug" | "strategy">;
  definition: ToolDefinitionJson;
  limitations?: string | null;
  locale: Locale;
}): ToolGuide {
  const t = translator(locale);
  const files = definition.files;
  const clientSide = tool.strategy === "CLIENT_SIDE" || (tool.strategy === "HYBRID" && !files);
  // File & Archive Tools (guide.file.*) and Document & Office Tools (guide.office.*) share one guide shape: add files, press Run, download or read the result
  const officeGroup = officeGroupOf(tool.slug);
  const dataGroup = dataGroupOf(tool.slug);
  const qrGroup = qrGroupOf(tool.slug);
  const calcGroup = calcGroupOf(tool.slug);
  const timeGroup = timeGroupOf(tool.slug);
  const unitGroup = unitGroupOf(tool.slug);
  const randomGroup = randomGroupOf(tool.slug);
  const colorGroup = colorGroupOf(tool.slug);
  const fontGroup = fontGroupOf(tool.slug);
  const extraTool = extraToolOf(tool.slug);
  const fileGroup: string | null = fileGroupOf(tool.slug) ?? officeGroup ?? dataGroup ?? qrGroup ?? calcGroup ?? timeGroup ?? unitGroup ?? randomGroup ?? colorGroup ?? fontGroup ?? (extraTool ? extraTool.group : null);
  const fns = extraTool ? extraTool.ns : fontGroup ? "font" : colorGroup ? "color" : randomGroup ? "random" : unitGroup ? "unit" : timeGroup ? "time" : calcGroup ? "calc" : qrGroup ? "qr" : dataGroup ? "data" : officeGroup ? "office" : "file";
  const accepts = (files?.accept ?? []).map((a) => a.toLowerCase());
  // "*" means any file type (File & Archive Tools): it is not a format worth listing as a pill
  const anyFile = accepts.includes("*");
  const inputFormats = accepts.filter((a) => a !== "*").map((a) => a.toUpperCase());
  const outputExts = (definition.output ?? "").split("|").map((o) => o.trim().toLowerCase()).filter(Boolean);
  // "text", "json" and "file" describe how a result is shown, not a file format, so File Tools leave them out of the format pills
  // developer tools (guide.dev.*) and text tools (guide.text.*) share one shape: paste text, press Run, copy the result
  const devOnly = devGroupOf(tool.slug);
  const textOnly = devOnly ? null : textGroupOf(tool.slug);
  const devGroup = devOnly ?? textOnly;
  const ns = devOnly ? "dev" : "text";
  // developer and text tools take pasted text, so there are no input file formats and "text" is not a file format worth showing
  const outputFormats = outputExts.filter((o) => !(devGroup && o === "text") && !(fileGroup && ["text", "json", "file"].includes(o))).map(dotted);
  const outputText = outputExts.map((o) => o.toUpperCase()).join(" / ");
  const acceptText = anyFile ? t("guide.file.anyFile") : inputFormats.join(", ");
  const acceptsPdf = accepts.includes(".pdf");
  const isOcr = /ocr|scan/.test(tool.slug);
  const optionLabels = (definition.options ?? []).map((o) => o.label).filter(Boolean);
  const bespoke = BESPOKE[tool.slug];
  const imageGroup = bespoke ? null : imageGroupOf(tool.slug);
  const devExtra = devGroup ? `guide.${ns}.x.${devOnly ? devExtraKey(tool.slug) : textExtraKey(tool.slug)}` : null;
  const imageExtra = imageGroup ? `guide.img.x.${imageExtraKey(tool.slug)}` : null;
  const fileExtra = fileGroup ? `guide.${fns}.x.${extraTool ? extraTool.extraKey : fontGroup ? fontExtraKey(tool.slug) : colorGroup ? colorExtraKey(tool.slug) : randomGroup ? randomExtraKey(tool.slug) : unitGroup ? unitExtraKey(tool.slug) : timeGroup ? timeExtraKey(tool.slug) : calcGroup ? calcExtraKey(tool.slug) : qrGroup ? qrExtraKey(tool.slug) : dataGroup ? dataExtraKey(tool.slug) : officeGroup ? officeExtraKey(tool.slug) : fileExtraKey(tool.slug)}` : null;
  const optional = (key: string): string | null => {
    const v = t(key);
    return v === key ? null : v;
  };

  const collect = (stem: string, max = 8): string[] => {
    const out: string[] = [];
    for (let i = 1; i <= max; i++) {
      const key = `${bespoke}.${stem}${i}`;
      const v = t(key);
      if (v === key) break;
      out.push(v);
    }
    return out;
  };

  // ---- steps ----
  let steps: string[];
  if (bespoke) {
    steps = collect("step");
  } else if (devGroup) {
    steps = [t(`guide.${ns}.stepText`, { label: optionLabels[0] ?? tool.name })];
    if (optionLabels.length > 1) steps.push(t("guide.stepOptions", { names: optionLabels.slice(1, 4).join(", ") }));
    steps.push(t(`guide.${ns}.stepRun`));
    steps.push(outputExts.includes("png") ? t(`guide.${ns}.stepDownloadImage`, { output: outputText }) : t(`guide.${ns}.stepCopy`));
  } else if (fileGroup) {
    steps = [];
    if (files) {
      const vars = { label: files.label, accept: acceptText, min: files.min, max: files.max };
      steps.push(files.max <= 1 ? t("guide.stepAddOne", vars) : files.min >= 2 ? t("guide.stepAddManyAtLeast", vars) : t("guide.stepAddMany", vars));
    } else {
      steps.push(t(`guide.${fns}.stepText`, { label: optionLabels[0] ?? tool.name }));
    }
    steps.push(optionLabels.length > 0 ? t("guide.stepOptions", { names: optionLabels.slice(0, 3).join(", ") }) : t("guide.stepNoOptions", { name: tool.name }));
    steps.push(t(`guide.${fns}.stepRun`));
    steps.push(outputExts.some((o) => o === "text" || o === "json") ? t(`guide.${fns}.stepRead`) : t(`guide.${fns}.stepDownload`));
  } else if (imageGroup) {
    steps = [];
    if (files) {
      const vars = { label: files.label, accept: acceptText, min: files.min, max: files.max };
      steps.push(files.max <= 1 ? t("guide.stepAddOne", vars) : files.min >= 2 ? t("guide.stepAddManyAtLeast", vars) : t("guide.stepAddMany", vars));
    } else {
      steps.push(t("guide.img.stepText", { label: optionLabels[0] ?? tool.name }));
    }
    steps.push(optionLabels.length > 0 ? t("guide.stepOptions", { names: optionLabels.slice(0, 3).join(", ") }) : t("guide.stepNoOptions", { name: tool.name }));
    steps.push(t("guide.img.stepRun"));
    steps.push(outputExts.includes("zip") ? t("guide.img.stepDownloadZip", { output: outputText }) : t("guide.stepDownload", { output: outputText || "PNG" }));
  } else {
    steps = [];
    if (files) {
      const vars = { label: files.label, accept: acceptText, min: files.min, max: files.max };
      steps.push(files.max <= 1 ? t("guide.stepAddOne", vars) : files.min >= 2 ? t("guide.stepAddManyAtLeast", vars) : t("guide.stepAddMany", vars));
    }
    if (definition.extraFile) steps.push(t("guide.stepExtra", { label: definition.extraFile.label }));
    steps.push(optionLabels.length > 0 ? t("guide.stepOptions", { names: optionLabels.slice(0, 3).join(", ") }) : t("guide.stepNoOptions", { name: tool.name }));
    steps.push(clientSide ? t("guide.stepRunClient") : t("guide.stepRun"));
    steps.push(clientSide ? t("guide.stepDownloadClient") : t("guide.stepDownload", { output: outputText || "PDF" }));
  }

  // ---- about ----
  const about = bespoke ? t(`${bespoke}.about`) : fileGroup ? t(`guide.${fns}.group.${fileGroup}.about`, { name: tool.name }) : devGroup ? t(`guide.${ns}.group.${devGroup}.about`, { name: tool.name }) : imageGroup ? t(`guide.img.group.${imageGroup}.about`, { name: tool.name }) : t(clientSide ? "guide.aboutClient" : "guide.aboutServer", { name: tool.name });

  // ---- limits ----
  const limits: string[] = bespoke ? collect("limit") : [];
  const hasScanLimit = acceptsPdf && !isOcr && !clientSide;
  if (devGroup) {
    const extra = optional(`${devExtra}.limit`);
    if (extra) limits.push(extra);
    limits.push(t(`guide.${ns}.group.${devGroup}.limit1`), t(`guide.${ns}.group.${devGroup}.limit2`), t(`guide.${ns}.limitSize`), t(`guide.${ns}.limitLocal`));
  } else if (fileGroup) {
    const extra = optional(`${fileExtra}.limit`);
    if (extra) limits.push(extra);
    limits.push(t(`guide.${fns}.group.${fileGroup}.limit1`), t(`guide.${fns}.group.${fileGroup}.limit2`));
    if (files && files.max > 1) limits.push(t(`guide.${fns}.limitMany`, { max: files.max }));
    limits.push(t(`guide.${fns}.limitSize`), t(`guide.${fns}.limitLocal`));
  } else if (imageGroup) {
    const extra = optional(`${imageExtra}.limit`);
    if (extra) limits.push(extra);
    limits.push(t(`guide.img.group.${imageGroup}.limit1`), t(`guide.img.group.${imageGroup}.limit2`));
    if (files && files.max > 1) limits.push(t("guide.img.limitMany", { max: files.max }));
    limits.push(t("guide.img.limitSize"), t("guide.limitGeneral"));
  } else if (!bespoke) {
    if (hasScanLimit) limits.push(t("guide.limitPdfScan", { ocr: OCR_TOOL_NAME }));
    if (!clientSide && outputExts.some((o) => REBUILD_OUTPUT.test(o)) && acceptsPdf) limits.push(t("guide.limitComplex"));
    if (!clientSide && (definition.requires === "libreoffice" || OFFICE_SLUG.test(tool.slug))) limits.push(t("guide.limitOffice"));
    if (outputExts.some((o) => IMAGE_OUTPUT.test(o)) || optionLabels.some((l) => /dpi|quality|resolution/i.test(l))) limits.push(t("guide.limitImage"));
  }
  if (acceptsPdf && !clientSide) limits.push(t("guide.limitProtected"));
  if (!clientSide && !imageGroup && !devGroup && !fileGroup) {
    limits.push(t("guide.limitSize"));
    limits.push(t("guide.limitGeneral"));
  }
  const note = limitations?.trim();
  if (!bespoke && !imageGroup && !devGroup && !fileGroup && note && locale === "en") limits.push(t("guide.limitToolNote", { note }));

  // ---- faqs ----
  const faqs: GuideFaq[] = [];
  if (devGroup) {
    const xq = optional(`${devExtra}.q`);
    const xa = optional(`${devExtra}.a`);
    if (xq && xa) faqs.push({ q: xq, a: xa });
    for (const n of [1, 2]) faqs.push({ q: t(`guide.${ns}.group.${devGroup}.faq${n}q`), a: t(`guide.${ns}.group.${devGroup}.faq${n}a`) });
    faqs.push({ q: t(`guide.${ns}.faqPrivateQ`), a: t(`guide.${ns}.faqPrivateA`) });
    faqs.push({ q: t(`guide.${ns}.faqFailQ`), a: t(`guide.${ns}.faqFailA`) });
  } else if (fileGroup) {
    const xq = optional(`${fileExtra}.q`);
    const xa = optional(`${fileExtra}.a`);
    if (xq && xa) faqs.push({ q: xq, a: xa });
    for (const n of [1, 2]) faqs.push({ q: t(`guide.${fns}.group.${fileGroup}.faq${n}q`), a: t(`guide.${fns}.group.${fileGroup}.faq${n}a`) });
    faqs.push({ q: t(`guide.${fns}.faqPrivateQ`), a: t(`guide.${fns}.faqPrivateA`) });
    faqs.push({ q: t(`guide.${fns}.faqFailQ`), a: t(`guide.${fns}.faqFailA`) });
  } else if (imageGroup) {
    const xq = optional(`${imageExtra}.q`);
    const xa = optional(`${imageExtra}.a`);
    if (xq && xa) faqs.push({ q: xq, a: xa });
    for (const n of [1, 2]) faqs.push({ q: t(`guide.img.group.${imageGroup}.faq${n}q`), a: t(`guide.img.group.${imageGroup}.faq${n}a`) });
    faqs.push({ q: t("guide.img.faqOriginalQ"), a: t("guide.img.faqOriginalA") });
  } else if (bespoke) {
    for (let i = 1; i <= 8; i++) {
      const q = t(`${bespoke}.faq${i}q`);
      if (q === `${bespoke}.faq${i}q`) break;
      faqs.push({ q, a: t(`${bespoke}.faq${i}a`) });
    }
  } else if (locale === "en") {
    for (const f of definition.faq ?? []) if (f.q && f.a) faqs.push({ q: f.q, a: f.a });
  }
  if (!devGroup && !fileGroup) faqs.push({ q: t("guide.faqPrivateQ"), a: t(clientSide ? "guide.faqPrivateAClient" : "guide.faqPrivateA") });
  if (inputFormats.length > 0 && outputText && !fileGroup) faqs.push({ q: t("guide.faqFormatsQ"), a: t("guide.faqFormatsA", { accept: acceptText, output: outputText }) });
  if (!clientSide && !devGroup && !fileGroup) faqs.push({ q: t("guide.faqSlowQ"), a: t(imageGroup ? "guide.img.faqSlowA" : "guide.faqSlowA") });
  if (hasScanLimit && !bespoke) faqs.push({ q: t("guide.faqScanQ"), a: t("guide.faqScanA", { ocr: OCR_TOOL_NAME }) });
  if (!clientSide && !devGroup && !fileGroup) faqs.push({ q: t("guide.faqFailQ"), a: t(imageGroup ? "guide.img.faqFailA" : "guide.faqFailA") });

  return {
    about,
    steps,
    inputFormats,
    outputFormats,
    limits,
    faqs,
    privacy: t(fileGroup ? `guide.${fns}.privacyNote` : devGroup ? `guide.${ns}.privacyNote` : clientSide ? "guide.privacyNoteClient" : "guide.privacyNote"),
    clientSide,
  };
}
