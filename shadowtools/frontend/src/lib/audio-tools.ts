/* The 20 Audio Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/audio-tools.json); this file only classifies slugs. */

export type AudioGroup = "convert" | "edit" | "analyze";

export const AUDIO_GROUPS: Record<AudioGroup, readonly string[]> = {
  convert: ["audio-format-converter", "audio-compressor-size-reducer", "audio-channel-mono-stereo-converter", "audio-ringtone-maker"],
  edit: [
    "audio-trimmer-cutter",
    "audio-merger-joiner",
    "audio-volume-normalizer-booster",
    "audio-speed-pitch-changer",
    "audio-reverse-loop-maker",
    "audio-silence-trimmer-splitter",
    "audio-fade-in-out-editor",
    "audio-noise-reduction-highpass-filter",
    "audio-bass-treble-equalizer",
    "audio-stereo-panner-balance",
    "audio-vocal-karaoke-reducer",
    "audio-split-into-equal-segments",
    "audio-mix-voiceover-background",
  ],
  analyze: ["audio-waveform-spectrogram-image-generator", "audio-metadata-tag-editor", "audio-inspector-ffprobe"],
};

const GROUP_BY_SLUG = new Map<string, AudioGroup>(
  (Object.entries(AUDIO_GROUPS) as [AudioGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const AUDIO_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function audioGroupOf(slug: string): AudioGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "audio-format-converter" -> "audioFormatConverter": the key stem used for per-tool extra guide copy (guide.audio.x.<stem>). */
export function audioExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
