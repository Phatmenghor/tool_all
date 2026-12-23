/* What the media studio knows about each audio / video tool: what kind of media it takes, which part-to-keep boxes it has,
 * and which options can be heard or seen live in the player. Everything else comes from the tool's own option list. */

export type MediaKind = "audio" | "video";

/** How the part to keep is stored in the options. */
export interface TrimConfig {
  /** "end": start + end boxes (empty end = to the end). "length" / "duration": start + a number of seconds. */
  end: "end" | "length" | "duration";
  minLen: number;
  maxLen?: number;
  defaultLen?: number;
  /** The engine reads fade_in / fade_out (the audio trimmer). */
  fades?: boolean;
}

export type QuickControl = "speed" | "gain" | "rotate";

export interface MediaConfig {
  kind: MediaKind;
  trim?: TrimConfig;
  /** The files are joined in the order shown. */
  merge?: boolean;
  /** Controls shown above the options that change the player live. */
  quick?: QuickControl[];
  /** Speed range of the live control (the tool's own limits). */
  speedRange?: [number, number];
}

export const MEDIA_CONFIG: Record<string, MediaConfig> = {
  "audio-format-converter": { kind: "audio" },
  "audio-trimmer-cutter": { kind: "audio", trim: { end: "end", minLen: 0.1, fades: true } },
  "audio-merger-joiner": { kind: "audio", merge: true },
  "audio-compressor-size-reducer": { kind: "audio" },
  "audio-volume-normalizer-booster": { kind: "audio", quick: ["gain"] },
  "audio-speed-pitch-changer": { kind: "audio", quick: ["speed"], speedRange: [0.5, 2] },
  "audio-ringtone-maker": { kind: "audio", trim: { end: "length", minLen: 1, maxLen: 40, defaultLen: 30 } },
  "audio-noise-reduction-highpass-filter": { kind: "audio" },
  "video-format-converter": { kind: "video" },
  "video-compressor-target-size": { kind: "video" },
  "video-trimmer-cutter": { kind: "video", trim: { end: "end", minLen: 0.2 } },
  "video-merger-concatenator": { kind: "video", merge: true },
  "video-resizer-aspect-ratio-cropper": { kind: "video" },
  "video-to-audio-extractor": { kind: "video", trim: { end: "end", minLen: 0.2 } },
  "video-mute-remove-audio": { kind: "video" },
  "video-to-gif-converter": { kind: "video", trim: { end: "duration", minLen: 0.5, maxLen: 30, defaultLen: 5 } },
  "video-speed-changer": { kind: "video", quick: ["speed"], speedRange: [0.25, 4] },
  "video-rotate-flip-editor": { kind: "video", quick: ["rotate"] },
};

export const MEDIA_CATALOGS = ["audio-tools", "video-tools"] as const;

/** Returns the media studio settings for a tool slug. */
export const configFor = (slug: string): MediaConfig | undefined => MEDIA_CONFIG[slug];
