import type { ClientTool } from "@/tools/types";

function splitWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function toTitleCase(text: string): string {
  return text.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function toSentenceCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase());
}

export function convertCase(text: string, caseType: string): string {
  switch (caseType) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "title":
      return toTitleCase(text);
    case "sentence":
      return toSentenceCase(text);
    case "camel": {
      const words = splitWords(text);
      return words
        .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
        .join("");
    }
    case "pascal":
      return splitWords(text)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join("");
    case "snake":
      return splitWords(text).map((w) => w.toLowerCase()).join("_");
    case "kebab":
      return splitWords(text).map((w) => w.toLowerCase()).join("-");
    case "constant":
      return splitWords(text).map((w) => w.toUpperCase()).join("_");
    case "inverse":
      return Array.from(text)
        .map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()))
        .join("");
    default:
      return text;
  }
}

const caseConverter: ClientTool = {
  engineCode: "case-converter",
  liveRun: true,
  inputLabel: "Source Text",
  outputLabel: "Converted Text",
  inputPlaceholder: "Type or paste text to convert case...",
  downloadFilename: "converted.txt",
  examples: [
    {
      label: "Heading to Title Case",
      text: "welcome to shadowtools free online utilities",
      options: { caseType: "title" },
    },
    {
      label: "Identifier to snake_case",
      text: "getUserAccountBalance",
      options: { caseType: "snake" },
    },
  ],
  run({ text, options }) {
    if (!text) return { text: "", stats: [] };
    const caseType = String(options.caseType ?? "upper");
    const out = convertCase(text, caseType);
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text.split(/\r?\n/).length;
    return {
      text: out,
      stats: [
        { label: "Characters", value: out.length },
        { label: "Words", value: words },
        { label: "Lines", value: lines },
      ],
    };
  },
};

export default caseConverter;
