/* Workspaces for Encoding & Decoding tools. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { EncodingEditorLayout, EncodingFileLayout, EncodingFormLayout } from "./panels";

const SLUGS = CLIENT_CATEGORY_SLUGS["encoding-tools"];
const FORM_SLUGS = new Set<string>([
  "ascii-character-table",
  "encoding-vs-encryption-vs-hashing",
  "encoding-security-best-practices",
  ...SLUGS.filter((slug) => slug.endsWith("-reference")),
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
  "data-uri-to-svg": "html",
  "html-entity-encoder-decoder": "html",
};

const FILE_OPTIONS: Record<string, string[]> = {
  "mime-type-detector": ["input", "inputFormat", "fileName"],
  "file-signature-detector": ["input", "inputFormat"],
  "file-encoding-detector": ["input", "inputFormat"],
  "compression-format-detector": ["input", "inputFormat"],
  "file-character-encoding-converter": ["from", "to"],
  "gzip-to-base64": ["source", "level"],
  "zlib-to-base64": ["source", "level"],
};

for (const slug of SLUGS) {
  if (FILE_SLUGS.has(slug)) {
    registerToolScreen(slug, { layout: "file-batch", Layout: EncodingFileLayout, inlineOptions: FILE_OPTIONS[slug], live: false });
  } else if (FORM_SLUGS.has(slug)) {
    registerToolScreen(slug, { layout: "form-result", Layout: EncodingFormLayout, formFields: "all", outputLanguage: "json", live: false });
  } else if (slug === "caesar-cipher-encoder-decoder") {
    registerToolScreen(slug, { layout: "editor-output", inputLanguage: "text", outputLanguage: "text", live: false });
  } else {
    registerToolScreen(slug, {
      layout: "editor-output",
      Layout: EncodingEditorLayout,
      inlineOptions: ["mode", "inputFormat", "chain"],
      inputLanguage: "text",
      outputLanguage: OUTPUT_LANGS[slug] ?? "text",
      live: false,
    });
  }
}
