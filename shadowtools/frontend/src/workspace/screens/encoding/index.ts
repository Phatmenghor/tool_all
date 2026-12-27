/* Registers workspace screens for all Encoding & Decoding tools: editor + output, or a form for option-only tools. */
import { createElement } from "react";
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { FileBatchLayout } from "../../layouts/file-batch";
import type { CodeLanguage, ToolScreen } from "../../lib/types";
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

/** File tools whose engine also reads pasted hex / Base64 / data URI text: the paste box sits under the file drop. */
const PASTE_SLUGS = new Set<string>([
  "mime-type-detector",
  "file-signature-detector",
  "file-encoding-detector",
  "compression-format-detector",
]);

const PASTE_TEXT: Partial<OptionField> = {
  label: "Or paste hex, Base64 or a data URI",
  labelKh: "ឬបិទភ្ជាប់ hex, Base64 ឬ data URI",
  placeholder: "89 50 4E 47 …, iVBORw0KGgo… or data:image/png;base64,…",
  placeholderKh: "89 50 4E 47 …, iVBORw0KGgo… ឬ data:image/png;base64,…",
  rows: 5,
};

/** The stored definition calls the box "Input" in both languages, so it is renamed here before the file layout draws it. */
const PASTE_SCREEN: ToolScreen = {
  layout: "file-batch",
  inlineOptions: ["input", "inputFormat"],
  Layout: (props) =>
    createElement(FileBatchLayout, {
      ...props,
      shape: {
        ...props.shape,
        inlineFields: props.shape.inlineFields.map((f) => (f.name === "input" ? { ...f, ...PASTE_TEXT } : f)),
      },
    }),
  live: false,
};

for (const slug of CLIENT_CATEGORY_SLUGS["encoding-tools"]) {
  if (PASTE_SLUGS.has(slug)) {
    registerToolScreen(slug, PASTE_SCREEN);
    continue;
  }
  const layout = FILE_SLUGS.has(slug) ? "file-batch" : FORM_SLUGS.has(slug) ? "form-result" : "editor-output";
  registerToolScreen(slug, { layout, inputLanguage: "text", outputLanguage: OUTPUT_LANGS[slug] ?? "text", live: false });
}
