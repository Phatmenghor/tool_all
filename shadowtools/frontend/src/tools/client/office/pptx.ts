/* PowerPoint to Images: draws each slide in the browser (pptx-preview) and zips one picture per slide. */
import { FileOut } from "../shared/report";
import { xErr } from "../shared/xkit";
import { khOffice } from "./kh";
import { buildZipMap, needInputs, openOfficeZip, stemOf, type OfficeHandler } from "./common";
import { runtimeT } from "@/i18n/runtime";

const MIN_DPI = 50;
const MAX_DPI = 200;
const DEFAULT_DPI = 110;

const pad = (n: number) => String(n).padStart(3, "0");

/** A whole-number option inside its range, or the default when it is not given. */
function intOption(raw: unknown, def: number, min: number, max: number, label: string): number {
  if (raw === undefined || raw === null || raw === "") return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max)
    throw xErr("INVALID_NUMBER", runtimeT("engineErrors.office.mustBeAWholeNumber", { label, min, max }));
  return n;
}

export const PPTX_HANDLERS: Record<string, OfficeHandler> = {
  "powerpoint-to-images": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".pptx"], "PowerPoint presentation");
    // reject damaged, unsafe and macro-enabled files before drawing anything
    await openOfficeZip(up[0].bytes, "pptx");

    const format = String(p.format ?? "png");
    if (format !== "png" && format !== "jpg") throw xErr("VALIDATION_ERROR", runtimeT("engineErrors.office.pictureFormatMustBePng"));
    const dpi = intOption(p.dpi, DEFAULT_DPI, MIN_DPI, MAX_DPI, khOffice("Resolution (DPI)"));
    const firstSlide = intOption(p.firstSlide, 1, 1, 500, khOffice("First slide"));
    const lastSlide = intOption(p.lastSlide, 0, 0, 500, khOffice("Last slide"));

    const { pptxToImages } = await import("@/tools/pdf/office-to-pdf");
    let result;
    try {
      result = await pptxToImages(up[0].bytes.slice().buffer, { format, dpi, firstSlide, lastSlide });
    } catch (e) {
      throw xErr("CONVERSION_FAILED", e instanceof Error ? e.message : runtimeT("engineErrors.office.slidesCouldNotBeDrawn"));
    }

    const members = await Promise.all(
      result.images.map(async (img) => ({
        name: `slide-${pad(img.number)}.${format}`,
        data: new Uint8Array(await img.blob.arrayBuffer()),
      })),
    );
    const zip = buildZipMap(members);
    return new FileOut(new Blob([zip.slice().buffer], { type: "application/zip" }), `${stemOf(up[0].name)}-slides.zip`, {
      slides: members.length,
      dpi,
      format,
      imageContentType: format === "jpg" ? "image/jpeg" : "image/png",
      preview: members.slice(0, 12).map((m) => m.name),
    });
  },
};
