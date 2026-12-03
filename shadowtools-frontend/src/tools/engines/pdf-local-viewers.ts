import type { ClientTool } from "@/tools/types";

function makeLocalPdfViewer(engineCode: string, modeLabel: string): ClientTool {
  return {
    engineCode,
    hideTextInput: true,
    fileAccept: ".pdf",
    outputLabel: `${modeLabel} Info`,
    run({ files }) {
      const f = files?.[0];
      if (!f) return { text: "Select a local PDF file to open it directly in your browser (zero upload)." };
      const kb = (f.size / 1024).toFixed(1);
      return {
        text: `Opened locally: ${f.name} (${kb} KB)\nMode: ${modeLabel}`,
        stats: [
          { label: "File", value: f.name },
          { label: "Size", value: `${kb} KB` },
          { label: "Mode", value: modeLabel },
        ],
      };
    },
  };
}

export const pdfReader = makeLocalPdfViewer("pdf-reader", "Standard Reader");
export const pdfReadingMode = makeLocalPdfViewer("pdf-reading-mode", "Focused Reading Mode");
export const pdfPresentationMode = makeLocalPdfViewer("pdf-presentation-mode", "Presentation Mode");
export const pdfPageThumbnailViewer = makeLocalPdfViewer("pdf-page-thumbnail-viewer", "Page & Thumbnail Viewer");
