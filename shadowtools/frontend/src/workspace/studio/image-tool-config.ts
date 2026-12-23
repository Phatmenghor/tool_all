/* What each image tool's studio offers: its kind, how its options are grouped into panels, and which choices read best as chips. Everything else comes from the tool's own option schema. */
import type { OptionField } from "@/features/catalogs";
import type { FieldVariant } from "./image-controls";

export type StudioKind = "convert" | "compress" | "resize" | "crop" | "editor" | "watermark" | "collage" | "strip" | "ico" | "svg";

export type SectionId =
  "settings" | "size" | "crop" | "transform" | "adjust" | "filter" | "effects" | "output" | "text" | "look" | "layout" | "background";

export interface SectionDef {
  id: SectionId;
  fields: string[];
}

export interface ImageToolConfig {
  kind: StudioKind;
  sections: SectionDef[];
  variants: Record<string, FieldVariant>;
}

/** Most files one run takes (the engines stop at 20). */
export const MAX_STUDIO_FILES = 20;

const CONVERT: ImageToolConfig = {
  kind: "convert",
  sections: [{ id: "settings", fields: ["quality", "lossless", "background", "frames"] }],
  variants: {},
};

const CONFIGS: Record<string, ImageToolConfig> = {
  "jpg-to-png": CONVERT,
  "png-to-jpg": CONVERT,
  "webp-to-png": CONVERT,
  "png-to-webp": CONVERT,
  "webp-to-jpg": CONVERT,
  "jpg-to-webp": CONVERT,
  "heic-to-jpg": CONVERT,
  "svg-to-png": { kind: "svg", sections: [{ id: "settings", fields: ["width"] }], variants: {} },
  "ico-converter": { kind: "ico", sections: [{ id: "settings", fields: ["sizes"] }], variants: { sizes: "chips" } },
  "compress-image": { kind: "compress", sections: [{ id: "settings", fields: ["quality", "format", "max_width"] }], variants: {} },
  "resize-image": {
    kind: "resize",
    sections: [{ id: "size", fields: ["mode", "percent", "width", "height", "keep_aspect", "no_upscale"] }],
    variants: {},
  },
  "crop-image": { kind: "crop", sections: [{ id: "crop", fields: ["unit", "x", "y", "width", "height"] }], variants: {} },
  "image-editor": {
    kind: "editor",
    sections: [
      { id: "transform", fields: ["rotate", "flip", "straighten"] },
      { id: "adjust", fields: ["exposure", "brightness", "contrast", "saturation", "temperature", "hue", "gamma"] },
      { id: "filter", fields: ["filter"] },
      { id: "effects", fields: ["blur", "sharpen", "pixelate", "vignette", "noise", "corner_radius", "border_width", "border_color"] },
      { id: "output", fields: ["format", "quality"] },
    ],
    variants: { rotate: "chips", flip: "chips", filter: "chips" },
  },
  "watermark-image": {
    kind: "watermark",
    sections: [
      { id: "text", fields: ["text", "style", "font"] },
      { id: "look", fields: ["size", "opacity", "color", "angle", "shadow", "outline", "outline_color"] },
      { id: "output", fields: ["format", "quality"] },
    ],
    variants: { style: "select", font: "chips" },
  },
  "image-collage-maker": {
    kind: "collage",
    sections: [
      { id: "layout", fields: ["columns", "cell_size", "gap", "mode"] },
      { id: "background", fields: ["background", "transparent"] },
      { id: "output", fields: ["format"] },
    ],
    variants: {},
  },
  "strip-image-metadata": { kind: "strip", sections: [{ id: "output", fields: ["format", "quality"] }], variants: {} },
};

export const IMAGE_TOOL_SLUGS = Object.keys(CONFIGS);

/** Returns the image studio settings for a tool slug. */
export function imageToolConfig(slug: string): ImageToolConfig {
  return CONFIGS[slug] ?? CONVERT;
}

/** The panels for a tool: only fields it really has, and any field the config does not name goes to the last panel so none is ever lost. */
export function resolveSections(cfg: ImageToolConfig, fields: OptionField[]): SectionDef[] {
  const have = new Set(fields.map((f) => f.name));
  const named = new Set<string>();
  const out = cfg.sections
    .map((s) => ({ id: s.id, fields: s.fields.filter((n) => have.has(n)) }))
    .filter((s) => {
      s.fields.forEach((n) => named.add(n));
      return s.fields.length > 0;
    });
  const rest = fields.map((f) => f.name).filter((n) => !named.has(n));
  if (rest.length > 0) {
    if (out.length === 0) out.push({ id: "settings", fields: rest });
    else out[out.length - 1] = { ...out[out.length - 1], fields: [...out[out.length - 1].fields, ...rest] };
  }
  return out;
}

export const CROP_ASPECTS: { id: string; ratio: number | null | "original"; label: string }[] = [
  { id: "free", ratio: null, label: "" },
  { id: "original", ratio: "original", label: "" },
  { id: "1:1", ratio: 1, label: "1:1" },
  { id: "4:3", ratio: 4 / 3, label: "4:3" },
  { id: "3:2", ratio: 3 / 2, label: "3:2" },
  { id: "16:9", ratio: 16 / 9, label: "16:9" },
  { id: "3:4", ratio: 3 / 4, label: "3:4" },
  { id: "2:3", ratio: 2 / 3, label: "2:3" },
  { id: "9:16", ratio: 9 / 16, label: "9:16" },
];

export const RESIZE_PERCENT_PRESETS = [25, 50, 75, 150, 200];
export const RESIZE_WIDTH_PRESETS = [3840, 1920, 1280, 1080, 800, 512];
