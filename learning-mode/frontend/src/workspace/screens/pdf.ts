/* PDF family (pdf-tools): one full-screen screen for every tool, with a page-thumbnail grid and a large page on the right. */
import dynamic from "next/dynamic";
import { createElement } from "react";
import { AppSkeleton } from "@/components/custom";
import { registerToolScreen } from "../registry";
import type { LayoutProps } from "../lib/types";

/** Every PDF tool the screen serves (the same list as MIGRATED_PDF_SLUGS; a test keeps them equal). */
export const PDF_SCREEN_SLUGS = [
  "add-page-numbers",
  "compress-pdf",
  "delete-pdf-pages",
  "excel-to-pdf",
  "extract-pdf-pages",
  "jpg-to-pdf",
  "merge-pdf",
  "pdf-to-excel",
  "pdf-to-jpg",
  "pdf-to-png",
  "pdf-to-powerpoint",
  "pdf-to-word",
  "png-to-pdf",
  "powerpoint-to-pdf",
  "protect-pdf",
  "rearrange-pdf-pages",
  "rotate-pdf",
  "sign-pdf",
  "split-pdf",
  "unlock-pdf",
  "watermark-pdf",
  "word-to-pdf",
] as const;

// The screen (and the PDF engines behind it) load only when a PDF tool is opened.
const PdfWorkspace = dynamic(() => import("../panels/pdf-workspace").then((m) => m.PdfWorkspace), {
  ssr: false,
  loading: () =>
    createElement(
      "div",
      { className: "h-[calc(100dvh-5rem)] min-h-[520px] overflow-hidden rounded-2xl border border-border/80 bg-card", "aria-busy": true },
      createElement(AppSkeleton, { className: "m-3 h-[70%] rounded-xl" }),
    ),
});

for (const slug of PDF_SCREEN_SLUGS) {
  registerToolScreen(slug, { layout: "file-batch", Layout: (props: LayoutProps) => createElement(PdfWorkspace, props) });
}
