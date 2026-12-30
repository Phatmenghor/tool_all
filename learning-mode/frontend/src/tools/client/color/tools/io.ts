/* Group 12: colour import and export (25 tools) plus Group 3's color-palette-exporter and color-palette-importer. */
import { FileOut } from "../../shared/report";
import {
  base64ToBytes,
  bytesToBase64,
  decodeAco,
  decodeAse,
  decodeCsv,
  decodeGpl,
  decodePaletteByFormat,
  decodeSvg,
  encodeAco,
  encodeAse,
  encodeCss,
  encodeCsv,
  encodeDesignTokens,
  encodeGpl,
  encodeJs,
  encodeJson,
  encodeLess,
  encodePaletteExcel,
  encodePalettePdf,
  encodePalettePng,
  encodeScss,
  encodeSketch,
  encodeSvg,
  encodeTailwind,
} from "../core/io";
import { parsePaletteText, swatches, type PaletteItem } from "../core/kit";
import { alphaOf, bad, hexOf } from "../core/space";
import { listOpt, makeTool, sel, textOpt, textOut, type ColorTool } from "../core/spec";

const SAMPLE_PALETTE = "Primary: #2563eb\nSecondary: #7c3aed\nSuccess: #10b981\nWarning: #f59e0b\nDanger: #ef4444";
const SAMPLE_PALETTE_2 = "#0f172a\n#38bdf8\n#f8fafc";

const readPal = (raw: string): PaletteItem[] => {
  const items = parsePaletteText(raw);
  if (!items.length) throw bad("TOO_FEW_COLORS", "Enter at least one colour in the palette.");
  return items;
};

const textExporter = (ext: string, mime: string, encode: (items: PaletteItem[], name: string) => string): ColorTool =>
  makeTool(
    [listOpt("colors", 6), textOpt("name", "palette")],
    (o) => {
      const items = readPal(o.str("colors", "", true) ?? "");
      const name = o.str("name", "palette") ?? "palette";
      return textOut(encode(items, name), `${name.replace(/[^a-z0-9_-]/gi, "-") || "palette"}.${ext}`, mime, {
        count: items.length,
        format: ext,
      });
    },
    [{ colors: SAMPLE_PALETTE }, { colors: SAMPLE_PALETTE_2, name: "brand" }],
  );

const binaryExporter = (
  ext: string,
  mime: string,
  encode: (items: PaletteItem[], name: string) => Uint8Array | Promise<Uint8Array>,
): ColorTool =>
  makeTool(
    [listOpt("colors", 6), textOpt("name", "palette")],
    async (o) => {
      const items = readPal(o.str("colors", "", true) ?? "");
      const name = o.str("name", "palette") ?? "palette";
      const bytes = await encode(items, name);
      return new FileOut(new Blob([Uint8Array.from(bytes)], { type: mime }), `${name.replace(/[^a-z0-9_-]/gi, "-") || "palette"}.${ext}`, {
        count: items.length,
        format: ext,
        bytes: bytes.length,
      });
    },
    [{ colors: SAMPLE_PALETTE }, { colors: SAMPLE_PALETTE_2, name: "brand" }],
  );

const importReport = (format: string, items: PaletteItem[]) => {
  if (!items.length) throw bad("BAD_PALETTE", `No valid colours were found in the ${format.toUpperCase()} input.`);
  return {
    format,
    count: items.length,
    colors: items.map((it) => {
      const hex = hexOf(it.color, "map", alphaOf(it.color) < 1);
      return { name: it.name ?? hex, hex };
    }),
    swatches: swatches(
      items.map((it) => it.color),
      items.map((it) => it.name ?? hexOf(it.color)),
    ),
  };
};

const textImporter = (format: string, decode: (text: string) => PaletteItem[], examples: ColorTool["examples"]): ColorTool =>
  makeTool(
    [{ name: "input", type: "textarea", required: false, rows: 7 }],
    async (o, { files }) => {
      const text = files[0] ? await files[0].text() : (o.str("input", "", false, null, 500_000) ?? "");
      if (!text.trim()) throw bad("BAD_PALETTE", `Paste ${format.toUpperCase()} palette text or upload a file.`);
      return importReport(format, decode(text));
    },
    examples,
    {
      files: {
        label: `${format.toUpperCase()} palette file`,
        accept: [`.${format}`, "text/plain", "application/json", "image/svg+xml"],
        min: 0,
        max: 1,
      },
    },
  );

const binaryImporter = (format: "ase" | "aco", decode: (bytes: Uint8Array) => PaletteItem[], sampleB64: string): ColorTool =>
  makeTool(
    [{ name: "base64", type: "textarea", required: false, rows: 4, default: sampleB64 }],
    async (o, { files }) => {
      let bytes: Uint8Array;
      if (files[0]) bytes = new Uint8Array(await files[0].arrayBuffer());
      else {
        const b64 = (o.str("base64", "", false, null, 500_000) ?? "").trim();
        if (!b64) throw bad("BAD_PALETTE", `Upload a .${format} file or paste base64 bytes.`);
        bytes = base64ToBytes(b64);
      }
      return importReport(format, decode(bytes));
    },
    [{ base64: sampleB64 }, { base64: sampleB64 }],
    { files: { label: `.${format} binary swatch file`, accept: [`.${format}`, "application/octet-stream"], min: 0, max: 1 } },
  );

const SAMPLE_ASE_B64 = bytesToBase64(encodeAse(parsePaletteText("Blue: #2563eb\nGreen: #10b981")));
const SAMPLE_ACO_B64 = bytesToBase64(encodeAco(parsePaletteText("Blue: #2563eb\nGreen: #10b981")));

const EXPORT_FORMATS = [
  "json",
  "csv",
  "css",
  "scss",
  "less",
  "svg",
  "tailwind",
  "js",
  "ts",
  "design-tokens",
  "gpl",
  "sketch",
  "png",
  "pdf",
  "xlsx",
  "ase",
  "aco",
] as const;
const genericExporter = makeTool(
  [listOpt("colors", 6), sel("format", EXPORT_FORMATS, "css"), textOpt("name", "palette")],
  async (o) => {
    const items = readPal(o.str("colors", "", true) ?? "");
    const fmt = o.choice("format", EXPORT_FORMATS, "css");
    const name = o.str("name", "palette") ?? "palette";
    if (fmt === "png")
      return new FileOut(new Blob([Uint8Array.from(encodePalettePng(items))], { type: "image/png" }), `${name}.png`, {
        count: items.length,
        format: fmt,
      });
    if (fmt === "pdf")
      return new FileOut(new Blob([Uint8Array.from(encodePalettePdf(items, name))], { type: "application/pdf" }), `${name}.pdf`, {
        count: items.length,
        format: fmt,
      });
    if (fmt === "xlsx")
      return new FileOut(
        new Blob([Uint8Array.from(await encodePaletteExcel(items))], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        `${name}.xlsx`,
        { count: items.length, format: fmt },
      );
    if (fmt === "ase")
      return new FileOut(new Blob([Uint8Array.from(encodeAse(items))], { type: "application/octet-stream" }), `${name}.ase`, {
        count: items.length,
        format: fmt,
      });
    if (fmt === "aco")
      return new FileOut(new Blob([Uint8Array.from(encodeAco(items))], { type: "application/octet-stream" }), `${name}.aco`, {
        count: items.length,
        format: fmt,
      });
    const encoders: Record<string, () => [string, string, string]> = {
      json: () => [encodeJson(items), "json", "application/json"],
      csv: () => [encodeCsv(items), "csv", "text/csv"],
      css: () => [encodeCss(items, name), "css", "text/css"],
      scss: () => [encodeScss(items), "scss", "text/x-scss"],
      less: () => [encodeLess(items), "less", "text/plain"],
      svg: () => [encodeSvg(items), "svg", "image/svg+xml"],
      tailwind: () => [encodeTailwind(items), "js", "text/javascript"],
      js: () => [encodeJs(items, false), "js", "text/javascript"],
      ts: () => [encodeJs(items, true), "ts", "text/typescript"],
      "design-tokens": () => [encodeDesignTokens(items), "tokens.json", "application/json"],
      gpl: () => [encodeGpl(items, name), "gpl", "text/plain"],
      sketch: () => [encodeSketch(items), "sketchpalette", "application/json"],
    };
    const [text, ext, mime] = encoders[fmt]();
    return textOut(text, `${name}.${ext}`, mime, { count: items.length, format: fmt });
  },
  [
    { colors: SAMPLE_PALETTE, format: "css" },
    { colors: SAMPLE_PALETTE_2, format: "design-tokens" },
  ],
);

const IMPORT_FORMATS = ["auto", "json", "csv", "css", "svg", "gpl", "sketch", "ase", "aco"] as const;
const genericImporter = makeTool(
  [sel("format", IMPORT_FORMATS, "auto"), { name: "input", type: "textarea", required: false, rows: 7 }],
  async (o, { files }) => {
    const fmt = o.choice("format", IMPORT_FORMATS, "auto");
    if (files[0]) {
      const name = files[0].name.toLowerCase();
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const det =
        fmt !== "auto"
          ? fmt
          : name.endsWith(".ase")
            ? "ase"
            : name.endsWith(".aco")
              ? "aco"
              : name.endsWith(".gpl")
                ? "gpl"
                : name.endsWith(".svg")
                  ? "svg"
                  : name.endsWith(".csv")
                    ? "csv"
                    : name.endsWith(".sketchpalette")
                      ? "sketch"
                      : "json";
      return importReport(det, decodePaletteByFormat(det, bytes));
    }
    const text = o.str("input", "", false, null, 500_000) ?? "";
    if (!text.trim()) throw bad("BAD_PALETTE", "Paste palette content or upload a file.");
    const det = fmt !== "auto" ? fmt : text.trim().startsWith("GIMP Palette") ? "gpl" : text.trim().startsWith("<svg") ? "svg" : "json";
    return importReport(det, decodePaletteByFormat(det, text));
  },
  [
    { format: "css", input: ":root { --primary: #2563eb; --accent: #10b981; }" },
    { format: "gpl", input: "GIMP Palette\nName: Demo\n#\n 37  99 235\tBlue\n 16 185 129\tGreen" },
  ],
  { files: { label: "Palette file", accept: [".json", ".csv", ".css", ".svg", ".gpl", ".ase", ".aco", ".sketchpalette"], min: 0, max: 1 } },
);

export const ioTools: Record<string, ColorTool> = {
  "color-palette-exporter": genericExporter,
  "color-palette-importer": genericImporter,
  "color-palette-to-json": textExporter("json", "application/json", (items) => encodeJson(items)),
  "color-palette-to-csv": textExporter("csv", "text/csv", (items) => encodeCsv(items)),
  "color-palette-to-excel": binaryExporter("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", (items) =>
    encodePaletteExcel(items),
  ),
  "color-palette-to-css": textExporter("css", "text/css", (items, name) => encodeCss(items, name)),
  "color-palette-to-scss": textExporter("scss", "text/x-scss", (items) => encodeScss(items)),
  "color-palette-to-less": textExporter("less", "text/plain", (items) => encodeLess(items)),
  "color-palette-to-svg": textExporter("svg", "image/svg+xml", (items) => encodeSvg(items)),
  "color-palette-to-png": binaryExporter("png", "image/png", (items) => encodePalettePng(items)),
  "color-palette-to-pdf": binaryExporter("pdf", "application/pdf", (items, name) => encodePalettePdf(items, name)),
  "color-palette-to-tailwind-css": textExporter("js", "text/javascript", (items) => encodeTailwind(items)),
  "color-palette-to-javascript": textExporter("js", "text/javascript", (items) => encodeJs(items, false)),
  "color-palette-to-typescript": textExporter("ts", "text/typescript", (items) => encodeJs(items, true)),
  "color-palette-to-design-tokens": textExporter("tokens.json", "application/json", (items) => encodeDesignTokens(items)),
  "color-palette-to-adobe-swatch-exchange": binaryExporter("ase", "application/octet-stream", (items) => encodeAse(items)),
  "color-palette-to-adobe-color-table": binaryExporter("aco", "application/octet-stream", (items) => encodeAco(items)),
  "color-palette-to-gimp-palette": textExporter("gpl", "text/plain", (items, name) => encodeGpl(items, name)),
  "color-palette-to-sketch-palette": textExporter("sketchpalette", "application/json", (items) => encodeSketch(items)),
  "json-color-palette-importer": textImporter("json", (t) => parsePaletteText(t), [
    { input: '[{"name":"Blue","hex":"#2563eb"},{"name":"Green","hex":"#10b981"}]' },
    { input: '{"primary":"#2563eb","danger":"#ef4444"}' },
  ]),
  "csv-color-palette-importer": textImporter("csv", decodeCsv, [
    { input: "name,hex\nBlue,#2563eb\nGreen,#10b981" },
    { input: "Primary,#0f172a\nAccent,#38bdf8" },
  ]),
  "css-color-palette-importer": textImporter("css", (t) => parsePaletteText(t), [
    { input: ":root {\n  --primary: #2563eb;\n  --accent: #f59e0b;\n}" },
    { input: "--bg: #0f172a; --fg: #f8fafc;" },
  ]),
  "svg-color-palette-importer": textImporter("svg", decodeSvg, [
    { input: '<svg><rect fill="#2563eb"/><rect fill="#10b981"/></svg>' },
    { input: '<svg><circle fill="#ef4444" stroke="#f59e0b"/></svg>' },
  ]),
  "adobe-swatch-exchange-importer": binaryImporter("ase", decodeAse, SAMPLE_ASE_B64),
  "adobe-color-table-importer": binaryImporter("aco", decodeAco, SAMPLE_ACO_B64),
  "gimp-palette-importer": textImporter("gpl", decodeGpl, [
    { input: "GIMP Palette\nName: Demo\n#\n 37  99 235\tBlue\n 16 185 129\tGreen" },
    { input: "GIMP Palette\n#\n255   0   0\tRed\n  0   0 255\tBlue" },
  ]),
  "bulk-color-exporter": genericExporter,
};
