/* The 20 Printing & Scanning Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/printing-scanning-tools.json); this file only classifies slugs. */

export type PrtGroup = "sheets" | "scan" | "calc";

const PRT_GROUPS: Record<PrtGroup, readonly string[]> = {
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

export function prtGroupOf(slug: string): PrtGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
