/* Audio Tools that run in the browser (the audio code is loaded only when one of them is used). */
import { withBatch } from "../shared/batch";
import { pickSlugs, type ReportEngine } from "../shared/report";
import { CLIENT_CATEGORY_SLUGS } from "../slugs";
import {
  audioCompressor,
  audioConverter,
  audioMerger,
  audioNoiseReduction,
  audioRingtone,
  audioSpeedPitch,
  audioTrimmer,
  audioVolume,
} from "./tools";

const many = (engine: ReportEngine) => withBatch(engine, "audio.zip");

export const AUDIO_ENGINES = pickSlugs(
  {
    "audio-format-converter": many(audioConverter),
    "audio-trimmer-cutter": many(audioTrimmer),
    "audio-merger-joiner": audioMerger,
    "audio-compressor-size-reducer": many(audioCompressor),
    "audio-volume-normalizer-booster": many(audioVolume),
    "audio-speed-pitch-changer": many(audioSpeedPitch),
    "audio-ringtone-maker": many(audioRingtone),
    "audio-noise-reduction-highpass-filter": many(audioNoiseReduction),
  },
  CLIENT_CATEGORY_SLUGS["audio-tools"],
);
