/* The 20 Printing & Scanning Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/printing-scanning-tools.json); this file only classifies slugs. */

export type PrtGroup = "sheets" | "scan" | "calc";

export const PRT_GROUPS: Record<PrtGroup, readonly string[]> = {
  sheets: [
    "id-passport-photo-sheet-maker",
    "address-shipping-label-sheet-pdf",
    "poster-tiling-page-splitter",
    "print-bleed-crop-marks-pdf",
    "flashcard-printable-grid-pdf",
    "name-badge-tent-card-pdf",
    "printable-graph-lined-dot-grid-pdf",
    "business-card-sheet-pdf-maker",
    "photo-contact-sheet-pdf-maker",
    "envelope-address-layout-pdf",
    "receipt-thermal-58mm-80mm-preview",
    "mirror-flip-iron-on-print-pdf",
  ],
  scan: [
    "scan-cleanup-whiteboard-enhancer",
    "scan-auto-deskew-straightener",
    "print-dpi-resolution-checker",
    "ink-toner-coverage-estimator",
  ],
  calc: [
    "duplex-page-order-calculator",
    "poster-banner-margin-calculator",
    "paper-weight-gsm-caliper-converter",
    "book-spine-width-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, PrtGroup>(
  (Object.entries(PRT_GROUPS) as [PrtGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const PRT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function prtGroupOf(slug: string): PrtGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "id-passport-photo-sheet-maker" -> "idPassportPhotoSheetMaker": the key stem used for per-tool extra guide copy (guide.prt.x.<stem>). */
export function prtExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
