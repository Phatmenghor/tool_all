/* Registers workspace screens for all Encoding & Decoding tools: editor + output, or a form for option-only tools. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";

/** Tools without a main text editor (form only): reference lookups and file-only tools use the form layout. */
const FORM_SLUGS = new Set<string>([
  "ascii-character-table",
  ...CLIENT_CATEGORY_SLUGS["encoding-tools"].filter((s) => s.endsWith("-reference") || s === "encoding-vs-encryption-vs-hashing"),
]);

const FILE_SLUGS = new Set<string>([
  "file-to-base64",
  "image-to-base64",
  "pdf-to-base64",
  "audio-to-base64",
  "video-to-base64",
  "svg-to-base64",
  "font-to-base64",
  "file-to-hexadecimal",
  "file-to-binary",
  "file-to-data-uri",
  "image-to-data-uri",
  "file-encoding-detector",
  "file-character-encoding-converter",
  "gzip-to-base64",
  "zlib-to-base64",
  "mime-type-detector",
  "file-signature-detector",
  "compression-format-detector",
]);

const OUTPUT_LANGS: Record<string, CodeLanguage> = {
  "svg-to-data-uri": "text",
  "data-uri-to-svg": "html",
  "html-entity-encoder-decoder": "html",
};

for (const slug of CLIENT_CATEGORY_SLUGS["encoding-tools"]) {
  const layout = FILE_SLUGS.has(slug) ? "file-batch" : FORM_SLUGS.has(slug) ? "form-result" : "editor-output";
  registerToolScreen(slug, { layout, inputLanguage: "text", outputLanguage: OUTPUT_LANGS[slug] ?? "text", live: false });
}
