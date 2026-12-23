/* The 25 Video Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/video-tools.json); this file only classifies slugs. */

export type VideoGroup = "convert" | "edit" | "export";

export const VIDEO_GROUPS: Record<VideoGroup, readonly string[]> = {
  convert: ["video-format-converter", "video-compressor-target-size", "video-to-audio-extractor"],
  edit: [
    "video-trimmer-cutter",
    "video-merger-concatenator",
    "video-resizer-aspect-ratio-cropper",
    "video-mute-remove-audio",
    "video-replace-add-audio-track",
    "video-speed-changer",
    "video-rotate-flip-editor",
    "video-watermark-text-overlay",
    "video-crop-dimensions",
    "video-loop-boomerang-maker",
    "video-reverse-clip",
    "video-fade-in-out-editor",
    "video-brightness-contrast-filter",
    "video-grayscale-sepia-filter",
    "video-blur-pixelate-filter",
    "video-fps-frame-rate-changer",
    "video-burn-srt-subtitles",
    "video-split-into-equal-segments",
    "video-image-slideshow-maker",
  ],
  export: ["video-to-gif-converter", "video-frame-thumbnail-extractor", "video-metadata-inspector-stripper"],
};

const GROUP_BY_SLUG = new Map<string, VideoGroup>(
  (Object.entries(VIDEO_GROUPS) as [VideoGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const VIDEO_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function videoGroupOf(slug: string): VideoGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "video-format-converter" -> "videoFormatConverter": the key stem used for per-tool extra guide copy (guide.video.x.<stem>). */
export function videoExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
